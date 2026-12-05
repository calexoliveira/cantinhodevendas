import { z } from 'zod';
import { webLink } from './socialLinks';

export const sponsorInputSchema = z.object({
  name: z.string().trim().min(1).max(100),
  logoUrl: webLink,
  websiteUrl: webLink.nullable(),
}).strict();

export type SponsorInput = z.infer<typeof sponsorInputSchema>;
export type Sponsor = SponsorInput & { id: string };
