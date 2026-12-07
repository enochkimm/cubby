import type { ImageMaker } from './types.ts';

/** An image maker that stops after a set number of images, and can say how many it made. */
export interface LimitedImages extends ImageMaker {
  made(): number;
}

/**
 * Wraps an image maker so that it makes at most `limit` images in its lifetime. The engine's
 * cost caps already bound what one job can spend; this is a second, simpler bound for a
 * person who wants to say "no more than four pictures" across several jobs. An image past
 * the limit fails like any other image that could not be made, so the job keeps its brief
 * and carries on.
 */
export function limitImages(maker: ImageMaker, limit: number): LimitedImages {
  let made = 0;
  return {
    billing: maker.billing,
    model: maker.model,
    usdEach: maker.usdEach,
    made: () => made,
    async make(brief) {
      if (made >= limit) throw new Error(`The limit of ${limit} ${limit === 1 ? 'image' : 'images'} for this session is used up.`);
      // Counted before the request: an image that fails part-way may still have been charged.
      made += 1;
      return maker.make(brief);
    },
  };
}
