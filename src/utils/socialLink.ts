export type SocialLink = {
  label: string;
  icon: 'website' | 'facebook' | 'instagram' | 'linkedin' | 'whatsapp' | 'youtube' | 'x' | 'tiktok' | 'pinterest' | 'telegram' | 'link';
  url: string;
};

export function getSocialLink(url: string): Omit<SocialLink, 'url'> {
  const hostname = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  const matches = [
    [['facebook.com', 'fb.com'], 'facebook', 'Facebook'],
    [['instagram.com'], 'instagram', 'Instagram'],
    [['linkedin.com'], 'linkedin', 'LinkedIn'],
    [['whatsapp.com', 'wa.me'], 'whatsapp', 'WhatsApp'],
    [['youtube.com', 'youtu.be'], 'youtube', 'YouTube'],
    [['twitter.com', 'x.com'], 'x', 'X / Twitter'],
    [['tiktok.com'], 'tiktok', 'TikTok'],
    [['pinterest.com', 'pin.it'], 'pinterest', 'Pinterest'],
    [['telegram.me', 'telegram.org', 't.me'], 'telegram', 'Telegram'],
  ] as const;

  for (const [domains, icon, label] of matches) {
    if (domains.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`))) return { icon, label };
  }
  return { icon: 'link', label: 'Rede social' };
}
