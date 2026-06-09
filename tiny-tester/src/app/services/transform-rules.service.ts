import { Injectable } from '@angular/core';

export interface TransformRule {
  id: string;
  name: string;
  description: string;
  pattern: RegExp;
  getLabel: (match: string, ...groups: string[]) => string;
}

@Injectable({ providedIn: 'root' })
export class TransformRulesService {
  private readonly defaultRules: TransformRule[] = [
    {
      id: 'insert-if',
      name: 'InsertIf Block',
      // Matches both closing formats: <%/InsertIf%> and </%InsertIf%>
      // Opening tag uses tempered greedy token (?:(?!%>)[\s\S])* to stop at first %>
      // regardless of what characters (including %) appear in attributes.
      description: "Conditional blocks <%InsertIf...%>...</%InsertIf%> → [Personalization Rule]",
      pattern: /<%InsertIf(?:(?!%>)[\s\S])*%>[\s\S]*?(?:<%\/InsertIf%>|<\/%InsertIf%>)/,
      getLabel: () => 'Personalization Rule',
    },
    {
      id: 'for-each',
      name: 'ForEach Block',
      // Same robustness: handles <%/ForEach%> and </%ForEach%>
      description: "Loop blocks <%ForEach...%>...</%ForEach%> → [Expression]",
      pattern: /<%ForEach(?:(?!%>)[\s\S])*%>[\s\S]*?(?:<%\/ForEach%>|<\/%ForEach%>)/,
      getLabel: () => 'Expression',
    },
    {
      id: 'user-attribute',
      name: 'User Attribute',
      description: "User attribute expressions <%${user['attr']}%> → [attr]",
      pattern: /<%\$\{user\['([^']+)'\]\}%>/,
      getLabel: (_match: string, attrName: string) => attrName,
    },
    {
      id: 'generic',
      name: 'Generic Expression',
      // Catches any remaining <%...%> including standalone closing tags like <%/ForEach%>
      description: 'Any remaining <%...%> expression → [Expression]',
      pattern: /<%(?:(?!%>)[\s\S])*%>/,
      getLabel: () => 'Expression',
    },
  ];

  private customRules: TransformRule[] = [];

  getRules(): TransformRule[] {
    const allRules = [...this.defaultRules];
    const genericIdx = allRules.findIndex(r => r.id === 'generic');
    allRules.splice(genericIdx, 0, ...this.customRules);
    return allRules;
  }

  addCustomRule(rule: TransformRule): void {
    if (!this.customRules.find(r => r.id === rule.id)) {
      this.customRules.push(rule);
    }
  }

  removeCustomRule(id: string): void {
    this.customRules = this.customRules.filter(r => r.id !== id);
  }

  getCustomRules(): TransformRule[] {
    return [...this.customRules];
  }
}
