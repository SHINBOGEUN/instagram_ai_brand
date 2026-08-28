/**
 * Seed one realistic news Content for FLUX prompt smoke (no LLM, no FLUX).
 */
const {
  PrismaClient,
  ContentStatus,
  ContentType,
  ImagePipelineStatus,
  AnalysisStatus,
  SlideClaimLevel,
} = require('@prisma/client');

const p = new PrismaClient();

async function main() {
  let source = await p.newsSource.findFirst({ where: { isActive: true } });
  if (!source) {
    source = await p.newsSource.create({
      data: { name: '연합뉴스', type: 'MANUAL' },
    });
  }

  const brand = await p.brandGuide.findFirst({ where: { isDefault: true } });

  const news = await p.news.create({
    data: {
      title:
        '정부, AI 반도체 투자세액공제 확대… 국내 팹리스·파운드리 지원 강화',
      description:
        '정부가 AI 반도체 분야 투자에 대한 세액공제율을 높이고 국내 팹리스와 파운드리 생태계 지원을 확대한다고 발표했다.',
      content:
        '기획재정부는 오늘 AI 반도체 시설투자 세액공제율을 기존보다 상향 조정하는 세제 개편안을 공개했다. 국내 팹리스 스타트업과 파운드리 협력 프로젝트에도 별도 지원이 포함된다. 업계는 글로벌 경쟁 심화 속에서 국내 공급망 경쟁력 강화에 도움이 될 것으로 전망했다.',
      status: 'COLLECTED',
      language: 'ko',
      sourceId: source.id,
      category: 'economy',
    },
  });

  const analysis = await p.newsAnalysis.create({
    data: {
      newsId: news.id,
      version: 1,
      isLatest: true,
      status: AnalysisStatus.SUCCEEDED,
      summary:
        '정부가 AI 반도체 투자 세액공제를 확대하고 팹리스·파운드리 지원을 강화한다.',
      event: 'AI 반도체 투자세액공제 확대 발표',
      whyItMatters:
        '국내 반도체 공급망과 AI 인프라 경쟁력에 직접 영향을 주는 정책 변화다.',
      keywords: ['AI반도체', '세액공제', '팹리스', '파운드리', '투자'],
      analyzedAt: new Date(),
    },
  });

  const content = await p.content.create({
    data: {
      type: ContentType.SINGLE_IMAGE,
      status: ContentStatus.GENERATED,
      version: 1,
      isLatest: true,
      newsId: news.id,
      newsAnalysisId: analysis.id,
      brandGuideId: brand?.id,
      title: 'AI 반도체 세액공제 확대',
      hook: '정부가 AI 반도체 투자 지원을 확대합니다',
      imagePipelineStatus: ImagePipelineStatus.NOT_STARTED,
      attributionText: '출처: 연합뉴스',
      sourceName: source.name,
      slides: {
        create: [
          {
            order: 1,
            role: 'HOOK',
            headline: 'AI 반도체 세액공제 확대',
            subheadline: '팹리스·파운드리 지원 강화',
            body: '정부가 AI 반도체 시설투자 세액공제를 상향하고 국내 생태계 지원을 확대한다고 발표했습니다.',
            keyPoint: '국내 AI 반도체 공급망 경쟁력 강화',
            claimLevel: SlideClaimLevel.FACT,
            visualDirection: {
              visualStyle: 'editorial news photography',
              composition: 'subject left, clear bottom overlay zone',
              subject:
                'AI semiconductor wafer fabrication facility with engineers reviewing chip production panels',
              background:
                'clean modern semiconductor cleanroom with soft cool lighting',
              textPlacement: 'bottom',
              mood: 'serious hopeful industrial',
              avoidEmbeddedText: true,
            },
          },
        ],
      },
    },
    include: { slides: true, news: true, newsAnalysis: true },
  });

  console.log(
    JSON.stringify(
      {
        contentId: content.id,
        slideId: content.slides[0].id,
        newsTitle: content.news.title,
        headline: content.slides[0].headline,
        keyPoint: content.slides[0].keyPoint,
        visualDirection: content.slides[0].visualDirection,
      },
      null,
      2,
    ),
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => p.$disconnect());
