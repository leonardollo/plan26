import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Pedido do Leonardo: quem entra cai direto no plano, sem perguntas de boas-vindas na frente.
describe('entrada no plano', () => {
    it('o App não mostra as perguntas de boas-vindas', () => {
        const app = readFileSync('src/App.tsx', 'utf8');
        expect(app).not.toMatch(/<OnboardingWizard/);
        expect(app).not.toMatch(/import OnboardingWizard/);
    });
});
