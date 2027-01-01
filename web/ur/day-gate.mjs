// The core refuses city commands while it settles a day. This gate holds what
// the player asks for in that time, and runs it in order when the day is done.
export function createDayGate() {
  let closed = false;
  let waiting = [];
  return {
    get closed() { return closed; },
    get size() { return waiting.length; },
    close() { closed = true; },
    // Run [action] now, or when the day is settled.
    run(action) {
      if (closed) waiting.push(action);
      else action();
    },
    open() {
      closed = false;
      const actions = waiting;
      waiting = [];
      for (const action of actions) action();
    },
    // A stopped simulation or a new city makes the held actions meaningless.
    drop() {
      closed = false;
      waiting = [];
    },
  };
}
