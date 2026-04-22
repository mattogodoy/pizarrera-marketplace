import { prisma } from '@/lib/db';
import { suggestionSchema, type SuggestionInput } from './schema';

export async function createSuggestion(args: { suggestedById: string; input: SuggestionInput }) {
  const parsed = suggestionSchema.parse(args.input);
  return prisma.providerSuggestion.create({
    data: {
      suggestedById: args.suggestedById,
      name: parsed.name,
      category: parsed.category,
      contact: parsed.contact,
      notes: parsed.notes ?? '',
      status: 'pending',
    },
  });
}
