// Shared input state, written by DOM handlers and read every frame by the walker.
export const input = {
  keys: {},          // KeyboardEvent.code -> pressed
  joy: { x: 0, y: 0 }, // on-screen joystick, -1..1 (y: forward is +1)
  reset: false,      // set true to return to the spawn point
}
