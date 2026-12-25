/** The Mototeka engine kit's synthesiser (src/mototeka-engine.js of the kit, made a module). */
export interface MototekaRig { send(msg: Record<string, unknown>): void; dispose(): Promise<void> }
declare const MototekaAudio: {
  profiles: readonly { idle: number; limit: number }[];
  connect(opts: { context?: AudioContext; destination?: AudioNode; vehicle?: number }): Promise<MototekaRig>;
};
export default MototekaAudio;
