/** Every number that shapes the feel. Units: metres, seconds, radians; y points down; a positive angle is clockwise on screen. */
export const PX = 44;               // sprite pixels per metre (wheelbase 81 px = 1.84 m)
export const DT = 1 / 120, SUB = 5; // one step, and its sub-steps
export const GRAVITY = 9.81;
export const TURN_SHOW = 0.24;      // seconds the turn-around is drawn for (the car itself turns at once)

export const CHASSIS_M = 1, CHASSIS_I = 0.85;
export const WHEEL_M = 0.15, WHEEL_I = 0.01, WHEEL_R = 12 / PX;
export const AXLE_X = 0.923, AXLE_Y = 0.32;   // rest position of an axle from the chassis centre

export const SPRING = 80, DAMPING = 7, SAG = 0.061;   // SAG preloads the spring so the car rests with its axles at AXLE_Y
export const TRAVEL = 0.14, STOP = 1500;
export const SIDE_SPRING = 2000, SIDE_DAMPING = 22;

export const ENGINE_TORQUE = 3.2, MAX_SPIN = 52;      // spin of the driven wheel at top speed
export const BRAKE_TORQUE = 7;
export const GRIP = 1.5, BODY_GRIP = 0.4;
export const TILT_SPIN = 2.6, TILT_WAIT = 0.35;       // one lean: change of spin, and the pause before the next

export const HEAD = { x: 0.08, y: -0.42, r: 0.14 };
/** Points of the body that rest on the ground; x is forward. */
export const BUMPERS: readonly (readonly [number, number])[] = [[1.45, 0.18], [-1.45, 0.18], [0.45, 0.3], [0, 0.3], [-0.45, 0.3], [1.35, -0.12]];
/** Points that mean the car has landed on its roof. */
export const ROOF: readonly (readonly [number, number])[] = [[0.5, -0.66], [-0.2, -0.7], [-0.85, -0.62]];
export const BUMPER_R = 0.08;
