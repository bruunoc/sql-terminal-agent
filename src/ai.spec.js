import { describe, it } from 'node:test';
import { equal, deepEqual, rejects, throws } from 'node:assert';

// Cria um "ai" falso (mock) para o teste nao chamar a OpenAI de verdade.
// `resposta` e o que o generateText falso vai devolver.
function mockAi(t, resposta) {
    const generateText = t.mock.fn(async () => resposta);

    t.mock.module('ai', {
        exports: {
            generateText,
            Output: { object: (config) => config },
        },
    });

    t.mock.module('@ai-sdk/openai', {
        exports: {
            openai: (nomeDoModelo) => ({ nomeDoModelo }),
        },
    });

    return generateText;
}

// Importa o ai.js DEPOIS do mock, dentro do it.
// O "?caso=" faz o Node carregar uma copia nova do arquivo em cada teste,
// assim cada teste usa o seu proprio mock.
async function importarAi(caso) {
    return import(`./ai.js?caso=${caso}`);
}

describe('Testes para a camada de IA', () => {
    it('validateSql deve remover o ponto e virgula do final', async (t) => {
        mockAi(t, {});
        const { validateSql } = await importarAi('validate-ok');

        const output = validateSql('SELECT * FROM access_logs;');
        console.log('output:', output);

        equal(output, 'SELECT * FROM access_logs');
    });

    it('validateSql deve bloquear comandos perigosos', async (t) => {
        mockAi(t, {});
        const { validateSql } = await importarAi('validate-drop');

        throws(() => validateSql('DROP TABLE access_logs'), {
            message: 'Comando bloqueado: DROP',
        });
    });

    it('generateSqlObject deve devolver o SQL e a explicacao', async (t) => {
        const generateText = mockAi(t, {
            experimental_output: {
                sql: 'SELECT location, COUNT(*) FROM access_logs GROUP BY location;',
                explanation: 'Conta os acessos por localizacao.',
            },
        });
        const { generateSqlObject } = await importarAi('sql-ok');

        const output = await generateSqlObject('quantos acessos por localizacao?');
        console.log('output:', output);

        deepEqual(output, {
            sql: 'SELECT location, COUNT(*) FROM access_logs GROUP BY location',
            explanation: 'Conta os acessos por localizacao.',
        });
        equal(generateText.mock.callCount(), 1);
    });

    it('generateSqlObject deve dar erro se a IA sugerir um DELETE', async (t) => {
        mockAi(t, {
            experimental_output: {
                sql: 'DELETE FROM access_logs',
                explanation: 'Apaga tudo.',
            },
        });
        const { generateSqlObject } = await importarAi('sql-delete');

        await rejects(() => generateSqlObject('apaga tudo'), {
            message: 'Comando bloqueado: DELETE',
        });
    });

    it('generateSqlObject deve dar erro se a IA nao devolver SQL', async (t) => {
        mockAi(t, { experimental_output: {} });
        const { generateSqlObject } = await importarAi('sql-vazio');

        await rejects(() => generateSqlObject('qualquer coisa'), {
            message: 'O modelo nao retornou uma sugestão SQL valida.',
        });
    });

    it('generateTextAnswer deve devolver o texto sem espacos sobrando', async (t) => {
        mockAi(t, { text: '   Foram 500 acessos.   ' });
        const { generateTextAnswer } = await importarAi('answer');

        const output = await generateTextAnswer({
            question: 'quantos acessos?',
            sql: 'SELECT COUNT(*) FROM access_logs',
            rows: [{ 'COUNT(*)': 500 }],
        });
        console.log('output:', output);

        equal(output, 'Foram 500 acessos.');
    });
});
