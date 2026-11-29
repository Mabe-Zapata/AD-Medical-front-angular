import {
  Analyte,
  NewAnalyte,
  NewReference,
  NewRule,
  ReferenceDetail,
  ReferenceDraft,
  ReferenceRange,
  RuleDraft,
} from '../entities/knowledge';

/** Port to the clinical knowledge API. */
export abstract class KnowledgeRepository {
  abstract listAnalytes(): Promise<Analyte[]>;
  abstract createAnalyte(analyte: NewAnalyte): Promise<string>;
  /** `onDate` is `yyyy-mm-dd`; null lets the backend use today. */
  abstract listReferences(analyteId: string, onDate: string | null): Promise<ReferenceRange[]>;
  abstract createReference(analyteId: string, reference: NewReference): Promise<string>;
  abstract validateReference(referenceId: string): Promise<void>;
  /** One range with its analyte and source, for the review before validating it. */
  abstract getReference(referenceId: string): Promise<ReferenceDetail>;
  abstract createRule(rule: NewRule): Promise<string>;
  abstract validateRule(ruleId: string): Promise<void>;
  /** Draft rules (needs the validate or administer permission). */
  abstract listRuleDrafts(): Promise<RuleDraft[]>;
  /** Draft reference ranges of one analyte (the API requires the analyte for drafts). */
  abstract listReferenceDrafts(analyteId: string): Promise<ReferenceDraft[]>;
  /** How many validated rules there are (what the proposal engine can use). */
  abstract countValidatedRules(): Promise<number>;
  /** How many validated reference ranges there are, across every analyte. */
  abstract countValidatedReferences(): Promise<number>;
}
