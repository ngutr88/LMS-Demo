import type { StoredCourseRecord } from '../../storage/sprint2-seed-data';
import type { Sprint2StoreService } from '../../storage/sprint2-store.service';

export function isSafetyCourse(course: StoredCourseRecord, store: Sprint2StoreService): boolean {
  if (course.preventFastForward || course.code.toUpperCase().startsWith('AT')) return true;
  const program = course.programId ? store.getProgramById(course.programId) : undefined;
  return !!program && program.category.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().includes('an toan');
}
