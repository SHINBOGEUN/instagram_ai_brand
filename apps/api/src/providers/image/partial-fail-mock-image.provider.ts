import {
  ImageGenerationRequest,
  ImageGenerationResult,
  ImageProvider,
} from './image-provider.interface';
import { MockImageProvider } from './mock-image.provider';

/** Test provider: fails on the Nth generate() call (1-based). */
export class PartialFailMockImageProvider implements ImageProvider {
  readonly name = 'mock-partial-fail';
  private readonly inner = new MockImageProvider();
  private calls = 0;

  constructor(private readonly failOnCall: number) {}

  async generate(
    request: ImageGenerationRequest,
  ): Promise<ImageGenerationResult> {
    this.calls += 1;
    if (this.calls === this.failOnCall) {
      throw new Error(`Mock failure on call ${this.failOnCall}`);
    }
    return this.inner.generate(request);
  }
}
