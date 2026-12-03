import type { AtsType, CompanyBoard } from '../../domain/types/CompanyBoard.js';

export interface ICompanyBoardRegistry {
  listAll(): CompanyBoard[];
  listByAts(ats: AtsType): CompanyBoard[];
  listActiveByAts(ats: AtsType): CompanyBoard[];
  markInactive(ats: AtsType, boardIdentifier: string): void;
  markValidated(ats: AtsType, boardIdentifier: string, at?: Date): void;
}
