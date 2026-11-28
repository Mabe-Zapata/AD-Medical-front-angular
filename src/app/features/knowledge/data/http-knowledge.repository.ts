import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';

import { APP_SETTINGS } from '../../../core/config/app-settings';
import { toAppError } from '../../../core/http/api-error';
import {
  Analyte,
  NewAnalyte,
  NewReference,
  NewRule,
  ReferenceDetail,
  ReferenceDraft,
  ReferenceRange,
  RuleDraft,
} from '../domain/entities/knowledge';
import { KnowledgeRepository } from '../domain/ports/knowledge.repository';

interface AnalyteDto {
  id: string;
  nombre: string;
  unidad: string | null;
  tipo_valor: string;
}

interface ReferenceDto {
  id: string;
  version: number;
  unidad: string;
  minimo: number | null;
  maximo: number | null;
  sexo: string | null;
  edad_min_dias: number | null;
  edad_max_dias: number | null;
  metodo: string | null;
  tipo_muestra: string | null;
  contexto: string | null;
  fecha_inicio: string;
  fecha_fin: string | null;
}

interface ReferenceDetailDto extends ReferenceDto {
  estado: 'BORRADOR' | 'VALIDADA';
  analito: { nombre: string; unidad: string | null };
  fuente: { codigo: string; nombre: string; organizacion: string | null; url: string | null };
  validado_en: string | null;
}

interface RuleRowDto {
  id: string;
  codigo: string;
  version: number;
  nombre?: string | null;
}

interface ReferenceRowDto {
  id: string;
  analito_id: string;
  version: number;
  unidad: string;
  minimo: number | null;
  maximo: number | null;
}

interface IdDto {
  id: string;
}

/** Talks to /api/v1/knowledge and translates between the backend's Spanish fields and the domain. */
@Injectable()
export class HttpKnowledgeRepository extends KnowledgeRepository {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(APP_SETTINGS).apiBaseUrl}/knowledge`;

  async listAnalytes(): Promise<Analyte[]> {
    const response = await this.call(
      this.http.get<{ items: AnalyteDto[] }>(`${this.base}/analytes`),
    );
    return response.items.map((a) => ({
      id: a.id,
      name: a.nombre,
      unit: a.unidad,
      valueType: a.tipo_valor,
    }));
  }

  async createAnalyte(analyte: NewAnalyte): Promise<string> {
    const response = await this.call(
      this.http.post<IdDto>(`${this.base}/analytes`, {
        nombre: analyte.name,
        unidad: analyte.unit,
        tipo_valor: analyte.valueType,
      }),
    );
    return response.id;
  }

  async listReferences(analyteId: string, onDate: string | null): Promise<ReferenceRange[]> {
    const params = onDate ? new HttpParams().set('fecha', onDate) : undefined;
    const response = await this.call(
      this.http.get<{ items: ReferenceDto[] }>(`${this.base}/analytes/${analyteId}/references`, {
        params,
      }),
    );
    return response.items.map((r) => ({
      id: r.id,
      version: r.version,
      unit: r.unidad,
      min: r.minimo,
      max: r.maximo,
      sex: r.sexo,
      minAgeDays: r.edad_min_dias,
      maxAgeDays: r.edad_max_dias,
      method: r.metodo,
      sampleType: r.tipo_muestra,
      context: r.contexto,
      startDate: r.fecha_inicio,
      endDate: r.fecha_fin,
    }));
  }

  async createReference(analyteId: string, reference: NewReference): Promise<string> {
    const response = await this.call(
      this.http.post<IdDto>(`${this.base}/analytes/${analyteId}/references`, {
        fuente_id: reference.sourceId,
        unidad: reference.unit,
        minimo: reference.min,
        maximo: reference.max,
        sexo: reference.sex,
        edad_min_dias: reference.minAgeDays,
        edad_max_dias: reference.maxAgeDays,
        metodo: reference.method,
        tipo_muestra: reference.sampleType,
        contexto: reference.context,
        fecha_inicio: reference.startDate,
        fecha_fin: reference.endDate,
      }),
    );
    return response.id;
  }

  async getReference(referenceId: string): Promise<ReferenceDetail> {
    const r = await this.call(
      this.http.get<ReferenceDetailDto>(`${this.base}/references/${referenceId}`),
    );
    return {
      id: r.id,
      version: r.version,
      state: r.estado,
      analyteName: r.analito.nombre,
      analyteUnit: r.analito.unidad,
      sourceCode: r.fuente.codigo,
      sourceName: r.fuente.nombre,
      sourceOrganization: r.fuente.organizacion,
      sourceUrl: r.fuente.url,
      unit: r.unidad,
      min: r.minimo,
      max: r.maximo,
      sex: r.sexo,
      minAgeDays: r.edad_min_dias,
      maxAgeDays: r.edad_max_dias,
      method: r.metodo,
      sampleType: r.tipo_muestra,
      context: r.contexto,
      startDate: r.fecha_inicio,
      endDate: r.fecha_fin,
      validatedAt: r.validado_en,
    };
  }

  async validateReference(referenceId: string): Promise<void> {
    await this.call(this.http.post(`${this.base}/references/${referenceId}/validate`, null));
  }

  async createRule(rule: NewRule): Promise<string> {
    const response = await this.call(
      this.http.post<IdDto>(`${this.base}/rules`, {
        codigo: rule.code,
        nombre: rule.name,
        descripcion: rule.description,
        tipo: rule.type,
        expresion_logica: rule.logic,
        mensaje: rule.message,
        prioridad: rule.priority,
        criterios: rule.criteria.map((c) => ({
          analito_id: c.analyteId,
          operador: c.operator,
          umbral: c.threshold,
          unidad: c.unit,
        })),
      }),
    );
    return response.id;
  }

  async validateRule(ruleId: string): Promise<void> {
    await this.call(this.http.post(`${this.base}/rules/${ruleId}/validate`, null));
  }

  async listRuleDrafts(): Promise<RuleDraft[]> {
    const response = await this.call(
      this.http.get<{ items: RuleRowDto[] }>(`${this.base}/rules`, {
        params: new HttpParams().set('estado', 'BORRADOR'),
      }),
    );
    return response.items.map((r) => ({
      id: r.id,
      code: r.codigo,
      version: r.version,
      name: r.nombre ?? null,
    }));
  }

  async listReferenceDrafts(analyteId: string): Promise<ReferenceDraft[]> {
    const response = await this.call(
      this.http.get<{ items: ReferenceRowDto[] }>(`${this.base}/references`, {
        params: new HttpParams().set('estado', 'BORRADOR').set('analito_id', analyteId),
      }),
    );
    return response.items.map((r) => ({
      id: r.id,
      analyteId: r.analito_id,
      version: r.version,
      unit: r.unidad,
      min: r.minimo,
      max: r.maximo,
    }));
  }

  /** `GET /knowledge/rules` without a state answers the validated rules only. */
  async countValidatedRules(): Promise<number> {
    const response = await this.call(this.http.get<{ items: unknown[] }>(`${this.base}/rules`));
    return response.items.length;
  }

  /** Only drafts need the analyte; the validated ranges of every analyte come in one call. */
  async countValidatedReferences(): Promise<number> {
    const response = await this.call(
      this.http.get<{ items: unknown[] }>(`${this.base}/references`, {
        params: new HttpParams().set('estado', 'VALIDADA'),
      }),
    );
    return response.items.length;
  }

  private async call<T>(request: Observable<T>): Promise<T> {
    try {
      return await firstValueFrom(request);
    } catch (error) {
      throw toAppError(error);
    }
  }
}
