/** A request for one picture: what it should show, and its shape. */
export interface ImageBrief {
  prompt: string;
  /** Width to height, such as "4:3". */
  aspect: string;
}

export interface MadeImage {
  bytes: Uint8Array;
  extension: 'png' | 'jpg' | 'webp';
}

/**
 * Something that turns a brief into a picture. Like the Model interface, this is a seam: the
 * engine asks for an image and does not know who makes it, so tests use a stand-in.
 *
 * It is optional. Without one, a team's image briefs stay in its work as text.
 */
export interface ImageMaker {
  /** "real" means each image costs money, which the job's approval and cost caps must cover. */
  billing: 'real' | 'simulated';
  /** Shown in the cost log. */
  model: string;
  /**
   * What one image is expected to cost, in US dollars. The caps are checked against this
   * before each image is made, so it should err on the high side.
   */
  usdEach: number;
  make(brief: ImageBrief): Promise<MadeImage>;
}
