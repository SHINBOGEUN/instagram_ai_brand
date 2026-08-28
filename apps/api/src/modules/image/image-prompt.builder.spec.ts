import { ImagePromptBuilder } from './image-prompt.builder';

describe('ImagePromptBuilder', () => {
  const builder = new ImagePromptBuilder();

  it('builds a background prompt with brand and slide context', () => {
    const prompt = builder.buildBackgroundPrompt(
      {
        headline: 'AI chips surge',
        subheadline: 'Supply tightens',
        body: 'Demand is rising across data centers.',
        visualDirection: { scene: 'data center', mood: 'urgent' },
        role: 'MAIN',
      },
      {
        brandName: 'Default News Brand',
        primaryColor: '#0F6E56',
        secondaryColor: '#10233F',
        accentColor: '#E7F5F0',
        imageStyle: { aesthetic: 'editorial minimal' },
        toneOfVoice: 'clear and credible',
      },
    );

    expect(prompt).toContain('Default News Brand');
    expect(prompt).toContain('data center');
    expect(prompt).toContain('no embedded text');
  });
});
