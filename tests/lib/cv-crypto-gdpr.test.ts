import assert from 'node:assert/strict';
import { test } from '@jest/globals';
import {
  calcularResumoSha256Hex,
  cifrarTextoAes256Gcm,
  decifrarEnvelopeAes256Gcm,
  validarEstruturaEnvelopeAes256,
} from '../../src/lib/cv-crypto-aes256.ts';

test('AES-256-GCM cifra e decifra rascunhos CV e rejeita senha incorreta ou adulteração', async () => {
  const segredo = 'Belentani-2026-AES256!';
  const payload = JSON.stringify({ fullName: 'Pedro Belentani', profession: 'Independent Product Engineer' });

  const envelope = await cifrarTextoAes256Gcm(payload, segredo, 12_000);
  assert.equal(validarEstruturaEnvelopeAes256(envelope), true);
  assert.equal(envelope.cifradoBase64.includes('Belentani'), false);

  const restaurado = await decifrarEnvelopeAes256Gcm(envelope, segredo);
  assert.deepEqual(JSON.parse(restaurado), {
    fullName: 'Pedro Belentani',
    profession: 'Independent Product Engineer',
  });

  await assert.rejects(() => decifrarEnvelopeAes256Gcm(envelope, 'Senha-Errada-9999'));

  const adulterado = {
    ...envelope,
    cifradoBase64: envelope.cifradoBase64.slice(0, -4) + 'AAAA',
  };
  await assert.rejects(() => decifrarEnvelopeAes256Gcm(adulterado, segredo));
});

test('Integridade SHA-256 determinística para pacotes portáveis Art. 20 RGPD', async () => {
  const resumo = await calcularResumoSha256Hex('{"fullName":"Pedro Belentani","rgpd":true}');
  assert.match(resumo, /^[a-f0-9]{64}$/);
});
