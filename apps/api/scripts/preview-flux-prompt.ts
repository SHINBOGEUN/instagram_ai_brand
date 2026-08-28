import { PrismaClient } from '@prisma/client';
import { ImagePromptBuilder } from '../src/modules/image/image-prompt.builder';

const contentId = process.argv[2];
const p = new PrismaClient();

async function main() {
  const c = await p.content.findUnique({
    where: { id: contentId },
    include: {
      slides: { orderBy: { order: 'asc' } },
      news: true,
      newsAnalysis: true,
      brandGuide: true,
    },
  });
  if (!c?.slides[0]) throw new Error('content/slide missing');
  const s = c.slides[0];
  const brand =
    c.brandGuide ??
    (await p.brandGuide.findFirst({ where: { isDefault: true } }));
  if (!brand) throw new Error('brand missing');

  const { prompt, negativePrompt } = new ImagePromptBuilder().build(
    s.visualDirection as never,
    brand,
    { imageStyle: brand.imageStyle ?? 'clean editorial' },
    { themeHint: s.keyPoint || s.headline, sceneHint: s.body },
  );
  const finalPrompt = `${prompt}\n\nAvoid: ${negativePrompt}`;

  console.log(`CONTENT_ID=${c.id}`);
  console.log(`SLIDE_ID=${s.id}`);
  console.log(`NEWS_TITLE=${c.news?.title}`);
  console.log(`HEADLINE=${s.headline}`);
  console.log(`SUBHEADLINE=${s.subheadline}`);
  console.log(`KEYPOINT=${s.keyPoint}`);
  console.log(`BODY=${s.body}`);
  console.log(`SUMMARY=${c.newsAnalysis?.summary}`);
  console.log(`EVENT=${c.newsAnalysis?.event}`);
  console.log(`VISUAL=${JSON.stringify(s.visualDirection)}`);
  console.log('---FINAL_PROMPT---');
  console.log(finalPrompt);
  console.log('---CHECKS---');
  const genericDominates =
    /abstract city/i.test(finalPrompt) &&
    !/semiconductor|wafer|chip/i.test(finalPrompt);
  console.log(`abstract_city_dominates=${genericDominates}`);
  console.log(
    `has_chip_subject=${/semiconductor|wafer|chip/i.test(finalPrompt)}`,
  );
  console.log(`has_theme=${finalPrompt.includes(s.keyPoint ?? '')}`);
  console.log(`no_text_ban=${/No text/.test(finalPrompt)}`);
  console.log(`ratio_1_1=${/1:1/.test(finalPrompt)}`);
  console.log(`bottom_overlay=${/bottom/.test(finalPrompt)}`);
  if (genericDominates) {
    console.error('PROMPT_CHECK_FAILED');
    process.exit(2);
  }
  console.log('PROMPT_CHECK_OK');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => p.$disconnect());
