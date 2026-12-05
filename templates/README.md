# Templates de company DNA

Modelos completos e pré-preenchidos de `company_dna.md`, em português do Brasil. Cada um segue o esqueleto canônico descrito em [`docs/company-dna.md`](../docs/company-dna.md).

| Arquivo                                    | Nicho                                  |
| ------------------------------------------ | -------------------------------------- |
| [`agencia-marketing.md`](agencia-marketing.md) | Agência de marketing digital / tráfego |
| [`clinica-medica.md`](clinica-medica.md)   | Clínica médica ou odontológica         |
| [`imobiliaria.md`](imobiliaria.md)         | Imobiliária / corretagem               |
| [`b2b-saas.md`](b2b-saas.md)               | Software B2B por assinatura (SaaS)     |

## Como usar

1. Peça ao agente: "configurar minha empresa" (skill `sonar-dna`) e escolha o template do seu nicho. O agente copia o modelo, troca os `{{placeholders}}` pelos seus dados e salva em `workspace/company_dna.md`.
2. Ou copie manualmente: `cp templates/clinica-medica.md workspace/company_dna.md` e edite.

## Convenções

- Os títulos `## ` ficam em **inglês**: são chaves canônicas. O conteúdo está em português.
- `{{chaves duplas}}` marcam fatos que só você sabe (nome, números, cidade). Substitua todos antes de usar.
- Os textos de "Do Not Say" refletem preocupações reais de regulação, mas **não são aconselhamento jurídico**: confirme com seu jurídico ou conselho de classe.
