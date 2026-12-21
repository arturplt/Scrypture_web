type Draw = (canvas: HTMLCanvasElement, size: number, yaw: number, tilt: number, action: string, phase: number, outline?: boolean, bag?: boolean, zoom?: number, onlyBox?: boolean) => void;
export const drawArthur: Draw;
export const drawCompanion: Draw;
