/**
 * Módulo de criptografia autenticada AES-256-GCM no navegador e Node.js (Web Crypto API).
 * Padrão OWASP 2026: PBKDF2-HMAC-SHA-256 (210.000 iterações), salt aleatório de 16 bytes,
 * IV único de 12 bytes e tag de autenticação GCM de 128 bits.
 *
 * Hierarquia de idiomas: Português > Español > English (+ Català).
 */

export const VERSAO_ENVELOPE_AES256 = 1 as const;
export const ITERACOES_PBKDF2_PADRAO = 210_000;
export const TAMANHO_SALT_BYTES = 16;
export const TAMANHO_IV_BYTES = 12;

export interface EnvelopeCifradoAes256 {
  formato: 'belentani-cv-aes256-gcm';
  versao: typeof VERSAO_ENVELOPE_AES256;
  algoritmo: 'AES-256-GCM';
  kdf: 'PBKDF2-SHA-256';
  iteracoes: number;
  saltBase64: string;
  ivBase64: string;
  cifradoBase64: string;
  criadoEmIso: string;
}

function obterWebCrypto(): Crypto {
  const api = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
  if (!api || !api.subtle) {
    throw new Error('Web Crypto API (AES-256-GCM) indisponível neste ambiente.');
  }
  return api;
}

export function bytesParaBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binario = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binario += String.fromCharCode(bytes[i]);
  }
  return btoa(binario);
}

export function base64ParaBytes(valorBase64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(valorBase64, 'base64'));
  }
  const binario = atob(valorBase64);
  const saida = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) {
    saida[i] = binario.charCodeAt(i);
  }
  return saida;
}

async function derivarChaveAes256PorSenha(
  senha: string,
  salt: Uint8Array,
  iteracoes: number,
  usos: KeyUsage[],
): Promise<CryptoKey> {
  if (!senha || senha.trim().length < 8) {
    throw new Error('A frase-senha deve conter pelo menos 8 caracteres para derivação AES-256-GCM.');
  }
  const webCrypto = obterWebCrypto();
  const codificador = new TextEncoder();
  const materialBase = await webCrypto.subtle.importKey(
    'raw',
    codificador.encode(senha),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return webCrypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: iteracoes,
      hash: 'SHA-256',
    },
    materialBase,
    { name: 'AES-GCM', length: 256 },
    false,
    usos,
  );
}

export async function cifrarTextoAes256Gcm(
  textoPlano: string,
  senha: string,
  iteracoes = ITERACOES_PBKDF2_PADRAO,
): Promise<EnvelopeCifradoAes256> {
  const webCrypto = obterWebCrypto();
  const salt = webCrypto.getRandomValues(new Uint8Array(TAMANHO_SALT_BYTES));
  const iv = webCrypto.getRandomValues(new Uint8Array(TAMANHO_IV_BYTES));
  const chave = await derivarChaveAes256PorSenha(senha, salt, iteracoes, ['encrypt']);
  const dados = new TextEncoder().encode(textoPlano);

  const bufferCifrado = await webCrypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource, tagLength: 128 },
    chave,
    dados as BufferSource,
  );

  return {
    formato: 'belentani-cv-aes256-gcm',
    versao: VERSAO_ENVELOPE_AES256,
    algoritmo: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA-256',
    iteracoes,
    saltBase64: bytesParaBase64(salt),
    ivBase64: bytesParaBase64(iv),
    cifradoBase64: bytesParaBase64(new Uint8Array(bufferCifrado)),
    criadoEmIso: new Date().toISOString(),
  };
}

export function validarEstruturaEnvelopeAes256(valor: unknown): valor is EnvelopeCifradoAes256 {
  if (!valor || typeof valor !== 'object') return false;
  const reg = valor as Record<string, unknown>;
  return (
    reg.formato === 'belentani-cv-aes256-gcm' &&
    reg.versao === VERSAO_ENVELOPE_AES256 &&
    reg.algoritmo === 'AES-256-GCM' &&
    reg.kdf === 'PBKDF2-SHA-256' &&
    typeof reg.iteracoes === 'number' &&
    reg.iteracoes >= 10_000 &&
    reg.iteracoes <= 2_000_000 &&
    typeof reg.saltBase64 === 'string' &&
    typeof reg.ivBase64 === 'string' &&
    typeof reg.cifradoBase64 === 'string'
  );
}

export async function decifrarEnvelopeAes256Gcm(
  envelope: EnvelopeCifradoAes256,
  senha: string,
): Promise<string> {
  if (!validarEstruturaEnvelopeAes256(envelope)) {
    throw new Error('Envelope criptográfico AES-256-GCM inválido ou corrompido.');
  }
  const webCrypto = obterWebCrypto();
  const salt = base64ParaBytes(envelope.saltBase64);
  const iv = base64ParaBytes(envelope.ivBase64);
  const cifrado = base64ParaBytes(envelope.cifradoBase64);

  if (salt.byteLength !== TAMANHO_SALT_BYTES || iv.byteLength !== TAMANHO_IV_BYTES || cifrado.byteLength < 17) {
    throw new Error('Parâmetros binários do envelope AES-256-GCM fora da especificação.');
  }

  const chave = await derivarChaveAes256PorSenha(senha, salt, envelope.iteracoes, ['decrypt']);
  const decifrado = await webCrypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as BufferSource, tagLength: 128 },
    chave,
    cifrado as BufferSource,
  );
  return new TextDecoder().decode(decifrado);
}

export async function calcularResumoSha256Hex(conteudo: string): Promise<string> {
  const webCrypto = obterWebCrypto();
  const digest = await webCrypto.subtle.digest('SHA-256', new TextEncoder().encode(conteudo));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
