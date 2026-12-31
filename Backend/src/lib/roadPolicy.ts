import type { Grievance } from '@prisma/client';

// V1 routes to Public Works; V2–V4 route to the Road Inspection Cell.
const roadDepartments = ['D001', 'D021'];
export const roadVerificationScope = {
  categoryId: 'C001',
  departmentId: { in: roadDepartments },
  previousDepartmentId: null,
} as const;

export type RoadRouting = Pick<Grievance, keyof typeof roadVerificationScope | 'descriptionMasked'>;

// C001 also includes general road damage. Require a pothole in the complaint itself.
const pothole = /\b(?:pot[\s-]*holes?|holes?\s+(?:in|on)\s+(?:the\s+)?road|khadd(?:a|e|on)|gadd?h(?:a|e|on))\b|खड्ड|गड्ढ|गढ्ढ|گڑھ[اےو]/iu;

export function requiresRoadVerification(row: RoadRouting, workflow: { [key: string]: unknown }) {
  return row.categoryId === roadVerificationScope.categoryId &&
    roadDepartments.includes(row.departmentId) &&
    row.previousDepartmentId === null && workflow.department_transferred !== true &&
    pothole.test(row.descriptionMasked);
}
