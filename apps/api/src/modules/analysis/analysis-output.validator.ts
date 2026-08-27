import { BadRequestException, Injectable } from '@nestjs/common';
import {
  ImportanceDimensions,
  NewsAnalysisStructuredOutput,
} from './analysis.types';

@Injectable()
export class AnalysisOutputValidator {
  parseAndValidate(content: string): NewsAnalysisStructuredOutput {
    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch {
      throw new BadRequestException('AI returned malformed JSON');
    }

    if (!parsed || typeof parsed !== 'object') {
      throw new BadRequestException('AI JSON root must be an object');
    }

    const data = parsed as Record<string, unknown>;
    const summary = this.requireNonEmptyString(data.summary, 'summary');
    const event = this.requireNonEmptyString(data.event, 'event');
    const whyItMatters = this.requireNonEmptyString(
      data.whyItMatters,
      'whyItMatters',
    );
    const background =
      data.background === null
        ? null
        : this.requireNonEmptyString(data.background, 'background');

    const keyFacts = this.requireStringArray(data.keyFacts, 'keyFacts');
    const impact = this.requireStringArray(data.impact, 'impact');
    const keywords = this.requireStringArray(data.keywords, 'keywords');

    const facts = this.requireFacts(data.facts);
    const inferences = this.requireInferences(data.inferences);
    const uncertainties = this.requireUncertainties(data.uncertainties);

    if (facts.length === 0) {
      throw new BadRequestException('facts must contain at least one item');
    }

    const affectedEntities = this.requireEntities(data.affectedEntities);
    const importance = this.requireImportance(data.importance);

    return {
      summary,
      event,
      keyFacts,
      facts,
      inferences,
      uncertainties,
      affectedEntities,
      whyItMatters,
      background,
      impact,
      keywords,
      importance,
    };
  }

  private requireNonEmptyString(value: unknown, field: string): string {
    if (typeof value !== 'string' || value.trim().length === 0) {
      throw new BadRequestException(`${field} must be a non-empty string`);
    }
    return value.trim();
  }

  private requireStringArray(value: unknown, field: string): string[] {
    if (!Array.isArray(value)) {
      throw new BadRequestException(`${field} must be an array`);
    }
    return value.map((item, index) => {
      if (typeof item !== 'string' || item.trim().length === 0) {
        throw new BadRequestException(
          `${field}[${index}] must be a non-empty string`,
        );
      }
      return item.trim();
    });
  }

  private requireFacts(
    value: unknown,
  ): Array<{ text: string; evidence: string | null }> {
    if (!Array.isArray(value)) {
      throw new BadRequestException('facts must be an array');
    }
    return value.map((item, index) => {
      if (!item || typeof item !== 'object') {
        throw new BadRequestException(`facts[${index}] must be an object`);
      }
      const row = item as Record<string, unknown>;
      return {
        text: this.requireNonEmptyString(row.text, `facts[${index}].text`),
        evidence: this.requireNullableString(
          row.evidence,
          `facts[${index}].evidence`,
        ),
      };
    });
  }

  private requireInferences(
    value: unknown,
  ): Array<{ text: string; basis: string | null }> {
    if (!Array.isArray(value)) {
      throw new BadRequestException('inferences must be an array');
    }
    return value.map((item, index) => {
      if (!item || typeof item !== 'object') {
        throw new BadRequestException(`inferences[${index}] must be an object`);
      }
      const row = item as Record<string, unknown>;
      return {
        text: this.requireNonEmptyString(row.text, `inferences[${index}].text`),
        basis: this.requireNullableString(
          row.basis,
          `inferences[${index}].basis`,
        ),
      };
    });
  }

  private requireUncertainties(
    value: unknown,
  ): Array<{ text: string; reason: string | null }> {
    if (!Array.isArray(value)) {
      throw new BadRequestException('uncertainties must be an array');
    }
    return value.map((item, index) => {
      if (!item || typeof item !== 'object') {
        throw new BadRequestException(
          `uncertainties[${index}] must be an object`,
        );
      }
      const row = item as Record<string, unknown>;
      return {
        text: this.requireNonEmptyString(
          row.text,
          `uncertainties[${index}].text`,
        ),
        reason: this.requireNullableString(
          row.reason,
          `uncertainties[${index}].reason`,
        ),
      };
    });
  }

  private requireNullableString(value: unknown, field: string): string | null {
    if (value === null) return null;
    if (typeof value !== 'string') {
      throw new BadRequestException(`${field} must be string or null`);
    }
    return value.trim() || null;
  }

  private requireEntities(
    value: unknown,
  ): Array<{ name: string; type: string; role: string | null }> {
    if (!Array.isArray(value)) {
      throw new BadRequestException('affectedEntities must be an array');
    }
    return value.map((item, index) => {
      if (!item || typeof item !== 'object') {
        throw new BadRequestException(
          `affectedEntities[${index}] must be an object`,
        );
      }
      const row = item as Record<string, unknown>;
      const name = this.requireNonEmptyString(
        row.name,
        `affectedEntities[${index}].name`,
      );
      const type = this.requireNonEmptyString(
        row.type,
        `affectedEntities[${index}].type`,
      );
      const role =
        row.role === null
          ? null
          : typeof row.role === 'string'
            ? row.role.trim() || null
            : (() => {
                throw new BadRequestException(
                  `affectedEntities[${index}].role must be string or null`,
                );
              })();
      return { name, type, role };
    });
  }

  private requireImportance(value: unknown): ImportanceDimensions {
    if (!value || typeof value !== 'object') {
      throw new BadRequestException('importance must be an object');
    }
    const row = value as Record<string, unknown>;
    const keys: Array<keyof ImportanceDimensions> = [
      'publicInterest',
      'impact',
      'novelty',
      'discussionPotential',
      'relevance',
      'sourceReliability',
    ];
    const result = {} as ImportanceDimensions;
    for (const key of keys) {
      const score = row[key];
      if (typeof score !== 'number' || !Number.isInteger(score)) {
        throw new BadRequestException(`importance.${key} must be an integer`);
      }
      if (score < 1 || score > 10) {
        throw new BadRequestException(
          `importance.${key} must be between 1 and 10`,
        );
      }
      result[key] = score;
    }
    return result;
  }
}
