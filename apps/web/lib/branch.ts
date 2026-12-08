import { prisma, type Branch } from '@servicego/database';
import { DEPOK_BRANCH_ID } from '@servicego/shared';

export function isDepokBranch(branch: Pick<Branch, 'id' | 'name'>): boolean {
  return branch.id === DEPOK_BRANCH_ID || /depok/i.test(branch.name);
}

/**
 * Mengambil satu-satunya cabang aktif yang difokuskan (ServiceGo Depok).
 * Mencari berdasarkan ID seed Depok terlebih dahulu, lalu nama mengandung "depok",
 * dan fallback ke cabang pertama bila data nama/ID berbeda.
 */
export async function findDepokBranch(): Promise<Branch | null> {
  const byId = await prisma.branch.findUnique({ where: { id: DEPOK_BRANCH_ID } });
  if (byId) return byId;

  const byName = await prisma.branch.findFirst({
    where: { name: { contains: 'depok', mode: 'insensitive' } },
    orderBy: { name: 'asc' }
  });
  if (byName) return byName;

  return prisma.branch.findFirst({ orderBy: { name: 'asc' } });
}
