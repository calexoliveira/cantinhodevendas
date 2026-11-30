import { z } from 'zod';

export const testimonialSubjectTypes = ['store', 'product', 'service'] as const;

export const testimonialSubmissionSchema = z.object({
  name: z.string().trim().min(1).max(120),
  subjectType: z.enum(testimonialSubjectTypes),
  subjectName: z.string().trim().min(1).max(160),
  rating: z.number().int().min(1).max(5),
  quote: z.string().trim().min(1).max(1000),
}).strict();

export type TestimonialSubjectType = (typeof testimonialSubjectTypes)[number];
export type TestimonialSubmission = z.infer<typeof testimonialSubmissionSchema>;
export type Testimonial = TestimonialSubmission & { id: string; createdAt: string };
