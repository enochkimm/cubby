/**
 * What a company file needs. Import it as "#cubby":
 *
 *   import { defineCompany } from '#cubby';
 */
export { defineCompany } from './company/define.ts';
export { standardTeams } from './company/template.ts';
export type { Budget, Company, CompanyInput, Member, RouteStop, Rule, Team, TeamKind } from './company/types.ts';
export type { Script } from './model/scripted.ts';
