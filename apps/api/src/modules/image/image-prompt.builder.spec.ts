import { ImagePromptBuilder } from './image-prompt.builder';

describe('ImagePromptBuilder', () => {
  const builder = new ImagePromptBuilder();
  const brand = {
    brandName: 'Test',
    primaryColor: '#111111',
    accentColor: '#eeeeee',
    secondaryColor: '#222222',
    fontFamily: 'sans-serif',
  } as import('@prisma/client').BrandGuide;

  const visual = {
    visualStyle: 'editorial',
    composition: 'center subject',
    subject: 'city skyline',
    background: 'soft gradient',
    textPlacement: 'bottom third',
    mood: 'calm morning light',
    avoidEmbeddedText: true,
  };

  it('uses visualDirection fields in prompt', () => {
    const { prompt } = builder.build(visual, brand, {
      imageStyle: { mood: 'clean' },
    });
    expect(prompt).toContain('city skyline');
    expect(prompt).toContain('soft gradient');
    expect(prompt).toContain('bottom third');
    expect(prompt).toContain('#111111');
  });

  it('does not instruct the model to render headline or body as image text', () => {
    const { prompt } = builder.build(
      visual,
      brand,
      {},
      {
        themeHint: '오늘의 주요 뉴스',
        sceneHint: '새로운 정책이 발표됐습니다',
      },
    );
    expect(prompt).toMatch(/never as written|not as written|Do not paint/i);
    expect(prompt).toContain(EMBEDDED_BAN_SNIPPET);
    // Semantic theme may appear as visual guidance, but ban must remain
    expect(prompt).toContain('No text');
    expect(prompt).toContain('No letters');
  });

  it('requires avoidEmbeddedText true', () => {
    expect(() =>
      builder.build({ ...visual, avoidEmbeddedText: false }, brand, {}),
    ).toThrow('avoidEmbeddedText');
  });

  it('includes embedded text ban and negative prompt', () => {
    const { prompt, negativePrompt } = builder.build(visual, brand, {});
    expect(prompt).toContain('No text');
    expect(prompt).toContain('No watermark');
    expect(prompt).toMatch(/original AI|Do not recreate a specific real news photo/i);
    expect(negativePrompt).toContain('watermark');
    expect(negativePrompt).toMatch(/celebrity|trademark/i);
  });

  it('grounds vague subject (abstract city) in news theme visually', () => {
    const vague = {
      ...visual,
      subject: 'abstract city',
      background: 'gradient',
      composition: 'center',
      textPlacement: 'bottom',
      mood: 'calm',
    };
    const { prompt } = builder.build(vague, brand, {}, {
      themeHint: '시장에 큰 변화가 예상됩니다',
      sceneHint: '새로운 정책이 발표됐습니다',
    });

    expect(prompt).toContain('시장에 큰 변화가 예상됩니다');
    expect(prompt).toMatch(/news theme/i);
    expect(prompt).toMatch(/weak style hint|visual metaphor|imagery/i);
    expect(prompt).toContain('1:1');
    expect(prompt).toContain('bottom');
    expect(prompt).toContain('No text');
    expect(prompt).toContain('Do not paint');
    // Must still discourage generic skyline-only when theme exists
    expect(prompt).toMatch(/Prefer concrete|Ground the scene|depict the news theme/i);
  });

  it('builds FLUX-ready prompt that keeps overlay zone and bans Hangul in image', () => {
    const { prompt, negativePrompt } = builder.build(
      {
        visualStyle: 'editorial',
        composition: 'center',
        subject: 'abstract city',
        background: 'gradient',
        textPlacement: 'bottom',
        mood: 'calm',
        avoidEmbeddedText: true,
      },
      brand,
      { imageStyle: 'clean editorial' },
      {
        themeHint: '핵심 포인트',
        sceneHint: '본문',
      },
    );

    expect(prompt).toContain('Instagram');
    expect(prompt).toContain('negative space');
    expect(prompt).toContain('No captions');
    expect(negativePrompt).toMatch(/Hangul|Korean characters/i);
    expect(prompt).not.toMatch(/Render the text/i);
    expect(prompt).not.toMatch(/write the headline/i);
  });
});

const EMBEDDED_BAN_SNIPPET = 'No text. No letters. No numbers. No watermark. No logo. No captions.';
