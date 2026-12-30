export class Camera {
  fps = 0;
  private stream: MediaStream | null = null;
  private last = 0;

  constructor(private readonly video: HTMLVideoElement, private readonly onFrame: (t: number) => void) {
    const next = (now: number, meta: VideoFrameCallbackMetadata) => {
      const t = meta.captureTime ?? now;
      if (this.last && t > this.last) this.fps += 0.1 * (1000 / (t - this.last) - this.fps);
      this.last = t;
      this.onFrame(t);
      video.requestVideoFrameCallback(next);
    };
    video.requestVideoFrameCallback(next);
  }

  async start(deviceId?: string) {
    this.stream?.getTracks().forEach((track) => track.stop());
    // Frame rate matters far more than resolution: the model downsizes anyway.
    this.stream = await navigator.mediaDevices.getUserMedia({
      video: {
        width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60 },
        ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: 'user' }),
      },
    });
    this.video.srcObject = this.stream;
    await this.video.play();
  }

  get deviceId() { return this.stream?.getVideoTracks()[0]?.getSettings().deviceId; }

  static async list() {
    return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
  }
}
