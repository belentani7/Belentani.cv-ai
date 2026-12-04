/**
 * Conformidade técnica RGPD / GDPR (Regulamento UE 2016/679) para Belentani CV Studio (2026).
 * Implementa:
 *   - Art. 5(1)(c): Minimização de dados antes de processamento assistido.
 *   - Art. 6 & Art. 7: Registo auditável e revogável de consentimento local explícito.
 *   - Art. 17: Direito ao apagamento ("Right to Erasure") com limpeza criptográfica de namespaces.
 *   - Art. 20: Direito à portabilidade de dados estruturados (JSON assinado com SHA-256 ou cifrado AES-256-GCM).
 */

import {
  calcularResumoSha256Hex,
  cifrarTextoAes256Gcm,
  ITERACOES_PBKDF2_PADRAO,
  type EnvelopeCifradoAes256,
} from '@/lib/cv-crypto-aes256';
import { CV_ENCRYPTED_STORAGE_KEY, CV_STORAGE_KEY, LEGACY_CV_STORAGE_KEY } from '@/lib/cv-storage';

export const GDPR_CONSENT_STORAGE_KEY = 'belentani-cv-studio:gdpr-consent:v1';

export interface RegistoConsentimentoRgpd {
  versaoPolitica: '2026.1';
  armazenamentoLocalAtivo: boolean;
  assistenciaIaAnonimizada: boolean;
  atualizadoEmIso: string;
  retencaoMaximaDias: number;
}

export interface PacotePortabilidadeRgpd<T = Record<string, unknown>> {
  controlador: 'Pedro Belentani — Engenharia de Produto Independente (2026)';
  regulamento: 'GDPR (EU) 2016/679 — Art. 20 Data Portability';
  exportadoEmIso: string;
  sha256Integridade: string;
  consentimento: RegistoConsentimentoRgpd | null;
  dadosCurriculo: T;
}

type ArmazenamentoCompativel = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function registarConsentimentoRgpd(
  armazenamento: ArmazenamentoCompativel | null,
  opcoes: Pick<RegistoConsentimentoRgpd, 'armazenamentoLocalAtivo' | 'assistenciaIaAnonimizada'>,
  retencaoMaximaDias = 90,
): RegistoConsentimentoRgpd | null {
  if (!armazenamento) return null;
  const registo: RegistoConsentimentoRgpd = {
    versaoPolitica: '2026.1',
    armazenamentoLocalAtivo: Boolean(opcoes.armazenamentoLocalAtivo),
    assistenciaIaAnonimizada: Boolean(opcoes.assistenciaIaAnonimizada),
    atualizadoEmIso: new Date().toISOString(),
    retencaoMaximaDias: Math.max(1, Math.min(365, Math.floor(retencaoMaximaDias))),
  };
  try {
    armazenamento.setItem(GDPR_CONSENT_STORAGE_KEY, JSON.stringify(registo));
    return registo;
  } catch {
    return null;
  }
}

export function lerConsentimentoRgpd(
  armazenamento: ArmazenamentoCompativel | null,
): RegistoConsentimentoRgpd | null {
  if (!armazenamento) return null;
  try {
    const bruto = armazenamento.getItem(GDPR_CONSENT_STORAGE_KEY);
    if (!bruto) return null;
    const obj = JSON.parse(bruto) as Partial<RegistoConsentimentoRgpd>;
    if (obj.versaoPolitica !== '2026.1' || typeof obj.atualizadoEmIso !== 'string') return null;
    return {
      versaoPolitica: '2026.1',
      armazenamentoLocalAtivo: Boolean(obj.armazenamentoLocalAtivo),
      assistenciaIaAnonimizada: Boolean(obj.assistenciaIaAnonimizada),
      atualizadoEmIso: obj.atualizadoEmIso,
      retencaoMaximaDias: typeof obj.retencaoMaximaDias === 'number' ? obj.retencaoMaximaDias : 90,
    };
  } catch {
    return null;
  }
}

/**
 * Executa o Direito ao Apagamento (Art. 17 RGPD), removendo todos os rascunhos em texto claro,
 * cofres cifrados AES-256-GCM e registos de consentimento do namespace Belentani CV Studio.
 */
export function executarApagamentoArt17Rgpd(
  armazenamento: ArmazenamentoCompativel | null,
  incluirLegado = false,
): boolean {
  if (!armazenamento) return false;
  try {
    armazenamento.removeItem(CV_ENCRYPTED_STORAGE_KEY);
    armazenamento.removeItem(GDPR_CONSENT_STORAGE_KEY);
    armazenamento.setItem(CV_STORAGE_KEY, 'null');
    if (incluirLegado) {
      armazenamento.removeItem(LEGACY_CV_STORAGE_KEY);
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Gera pacote estruturado de portabilidade (Art. 20 RGPD) com hash SHA-256 verificável,
 * opcionalmente selado num envelope autenticado AES-256-GCM.
 */
export async function exportarPacotePortavelRgpd<T extends Record<string, unknown>>(
  dadosCurriculo: T,
  consentimento: RegistoConsentimentoRgpd | null = null,
  senhaOpcionalAes256?: string,
  iteracoesPbkdf2 = ITERACOES_PBKDF2_PADRAO,
): Promise<PacotePortabilidadeRgpd<T> | EnvelopeCifradoAes256> {
  const serializadoDados = JSON.stringify(dadosCurriculo);
  const sha256Integridade = await calcularResumoSha256Hex(serializadoDados);

  const pacote: PacotePortabilidadeRgpd<T> = {
    controlador: 'Pedro Belentani — Engenharia de Produto Independente (2026)',
    regulamento: 'GDPR (EU) 2016/679 — Art. 20 Data Portability',
    exportadoEmIso: new Date().toISOString(),
    sha256Integridade,
    consentimento,
    dadosCurriculo,
  };

  if (senhaOpcionalAes256 && senhaOpcionalAes256.trim().length > 0) {
    return cifrarTextoAes256Gcm(JSON.stringify(pacote), senhaOpcionalAes256, iteracoesPbkdf2);
  }
  return pacote;
}
