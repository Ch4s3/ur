import { depthFormat, desktopRenderer } from './desktop-render.mjs?v=21';
import { webglRenderer } from './webgl-render.mjs?v=8';
import { cameraProjection, fitCanvas, resolutionGovernor } from './camera.mjs?v=5';
import { configureWebGPUCanvas, requestWebGPUDevice, withDeadline } from '../host.mjs';

function diag(line) {
  let box = document.getElementById('webgpu-diag');
  if (!box) {
    box = document.createElement('pre');
    box.id = 'webgpu-diag';
    box.style.cssText = 'position:fixed;left:8px;top:170px;z-index:99999;max-width:60vw;white-space:pre-wrap;font:16px/1.3 monospace;background:#000c;color:#ff0;padding:8px';
    document.body.append(box);
  }
  box.textContent += line + '\n';
}
function frameMeter(canvas) {
  let box = document.getElementById('webgpu-meter');
  if (!box) {
    box = document.createElement('pre');
    box.id = 'webgpu-meter';
    box.style.cssText = 'position:fixed;left:8px;top:300px;z-index:99999;white-space:pre-wrap;font:18px/1.3 monospace;background:#000c;color:#0ff;padding:8px';
    document.body.append(box);
  }
  let times = [];
  const history = [];
  const tick = now => {
    times.push(now);
    if (now - times[0] >= 5000) {
      const d = times.slice(1).map((v, i) => v - times[i]).sort((a, b) => a - b);
      history.push(`${(d.length / ((now - times[0]) / 1000)).toFixed(1)} fps p50 ${d[d.length >> 1].toFixed(1)} p95 ${d[Math.floor(d.length * 0.95)].toFixed(1)} max ${d.at(-1).toFixed(0)}`);
      box.textContent = `canvas ${canvas.width}x${canvas.height} dpr ${devicePixelRatio} ${document.documentElement.dataset.renderer}\n` + history.slice(-8).join('\n');
      times = [now];
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
export async function makeRenderer(canvas, width, depth, rasterSun, atlasLayers) {
  frameMeter(canvas);
  const t0 = performance.now();
  diag(`gpu: ${!!navigator.gpu} ua: ${navigator.userAgent.slice(-40)}`);
  const device = await withDeadline(requestWebGPUDevice(), 3000, 'WebGPU did not respond.').catch(e => { diag('device: ' + e.message); return null; });
  diag(`device: ${!!device} after ${(performance.now() - t0).toFixed(0)} ms`);
  if (device) {
    device.addEventListener?.('uncapturederror', e => diag('uncaptured: ' + e.error.message.slice(0, 300)));
    device.pushErrorScope('validation');
    try {
      const t1 = performance.now();
      const attach = await withDeadline(prepareWebGPU(device, canvas, width, depth, rasterSun, atlasLayers),
        60000, 'WebGPU could not prepare the terrain.');
      diag(`prepared in ${(performance.now() - t1).toFixed(0)} ms`);
      const context = canvas.getContext('webgpu');
      diag(`context: ${!!context}`);
      const scope = await device.popErrorScope();
      if (scope) diag('validation: ' + scope.message.slice(0, 400));
      if (context) return attach(context);
    } catch (e) {
      diag('prepare failed: ' + (e?.message ?? e) + '\n' + String(e?.stack ?? '').slice(0, 300));
    }
    device.destroy();
  }
  diag('falling back to WebGL 2');
  return webglRenderer(canvas, width, depth, atlasLayers);
}

async function prepareWebGPU(device, canvas, width, depth, rasterSun, atlasLayers) {
  const format = navigator.gpu.getPreferredCanvasFormat();
  let context;
  const view = new Float32Array(36);
  const projection = view.subarray(4, 20);
  const viewBuffer = device.createBuffer({ size: view.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const depthFor = () => device.createTexture({
    size: [canvas.width, canvas.height], format: depthFormat,
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC | GPUTextureUsage.COPY_DST,
  });
  fitCanvas(canvas);
  let depthTexture = depthFor();
  const waterFormat = `${format}-srgb`;
  const desktop = await desktopRenderer(device, format, waterFormat, viewBuffer, width, depth, rasterSun, canvas, atlasLayers);
  let frame = 0;
  let priorCamera;
  // The GPU's time for one frame in flight at a time sets the resolution step.
  const governor = resolutionGovernor();
  let timing = false;
  // While the game is paused and nothing the solid pass draws has changed for
  // [settledFrames] frames (the sky light has converged by then), the solid
  // world is kept: its colour and depth are copied once and copied back each
  // frame instead of drawn. Water, clouds, sprites and rain still draw over it.
  const settledFrames = 72;
  let ground = null, groundKept = false;
  const groundFor = () => ({
    color: device.createTexture({ size: [canvas.width, canvas.height], format,
      usage: GPUTextureUsage.COPY_SRC | GPUTextureUsage.COPY_DST }),
    depth: device.createTexture({ size: [canvas.width, canvas.height], format: depthFormat,
      usage: GPUTextureUsage.COPY_SRC | GPUTextureUsage.COPY_DST }),
  });

  function render(_parcels, _harbour, hover, _landing, camera, { preview, layerColors, eruption, inspectedLot, paused = false } = {}) {
    let resized = false;
    if (fitCanvas(canvas, governor.scale)) {
      canvas.dataset.resolution = String(governor.scale);
      depthTexture.destroy();
      depthTexture = depthFor();
      desktop.resize();
      resized = true;
    }
    desktop.preview(preview, inspectedLot, eruption, hover, layerColors);
    view.set([width, depth, 0, frame++]);
    view.copyWithin(20, 8, 20);
    view.set(cameraProjection(camera, canvas.clientWidth / (canvas.clientHeight || 1)), 4);
    const sameCamera = priorCamera && camera.cx === priorCamera.cx && camera.cz === priorCamera.cz &&
      camera.yaw === priorCamera.yaw && camera.zoom === priorCamera.zoom;
    view.set(desktop.historyState(Boolean(sameCamera)), 32);
    priorCamera = { ...camera };
    const settled = desktop.settle() >= settledFrames && paused && sameCamera && !resized;
    if (!settled || resized) groundKept = false;
    if (resized && ground) { ground.color.destroy(); ground.depth.destroy(); ground = null; }
    const reuse = settled && groundKept;
    canvas.dataset.groundKept = String(reuse);
    device.queue.writeBuffer(viewBuffer, 0, view);
    const encoder = device.createCommandEncoder();
    const target = context.getCurrentTexture();
    const size = [canvas.width, canvas.height];
    if (reuse) {
      encoder.copyTextureToTexture({ texture: ground.color }, { texture: target }, size);
      encoder.copyTextureToTexture({ texture: ground.depth }, { texture: depthTexture }, size);
    } else {
      if (rasterSun) desktop.drawShadows(encoder);
      const attachments = [{
        view: target.createView(),
        clearValue: { r: 0.075, g: 0.29, b: 0.37, a: 1 }, loadOp: 'clear', storeOp: 'store',
      }];
      if (!rasterSun) attachments.push(...desktop.historyAttachments());
      const pass = encoder.beginRenderPass({ colorAttachments: attachments, depthStencilAttachment: {
        view: depthTexture.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store',
      } });
      desktop.draw(pass, projection);
      pass.end();
      desktop.traceSky(encoder, depthTexture);
      if (settled) {
        ground ??= groundFor();
        encoder.copyTextureToTexture({ texture: target }, { texture: ground.color }, size);
        encoder.copyTextureToTexture({ texture: depthTexture }, { texture: ground.depth }, size);
        groundKept = true;
      }
    }
    const water = encoder.beginRenderPass({
      colorAttachments: [{ view: target.createView({ format: waterFormat }), loadOp: 'load', storeOp: 'store' }],
      depthStencilAttachment: { view: depthTexture.createView(), depthLoadOp: 'load', depthStoreOp: 'discard' },
    });
    desktop.drawWater(water, projection);
    water.end();
    device.queue.submit([encoder.finish()]);
    // A kept frame says nothing of the GPU's speed at drawing the world.
    if (!timing && !document.hidden && !reuse) {
      timing = true;
      const start = performance.now();
      device.queue.onSubmittedWorkDone().then(() => {
        timing = false;
        if (!document.hidden) governor.record(performance.now() - start);
      });
    }
  }

  return target => {
    context = configureWebGPUCanvas(target, device, format, [`${format}-srgb`],
      GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC | GPUTextureUsage.COPY_DST);
    device.addEventListener('uncapturederror', event => console.error(event.error.message));
    return Object.assign(render, { desktop, backend: 'webgpu' });
  };
}
