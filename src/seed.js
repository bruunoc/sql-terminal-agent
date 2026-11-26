import { createWriteStream, stat, statSync } from 'node:fs';
import { faker } from '@faker-js/faker';
import { bytes } from 'node:stream/consumers';

const LOG_FILE = 'access.log';
const LOG_INTERVAL = 1 * 1000; // 1s
const maxRecords = Number(process.argv[2] || Infinity);

if (
    (!Number.isInteger(maxRecords) && Number.isFinite(maxRecords)) ||
    Number.isNaN(maxRecords) ||
    maxRecords <= 0
) {
    console.error('Uso: npm run seed  -- <quantidade>');
    console.error('A quantidade deve ser um número inteiro > 0 ');
    process.exit(1);
}

const stream = createWriteStream(LOG_FILE);

function generateUser() {
    return {
        ip: faker.internet.ip(),
        username: faker.internet.userName(),
        first_name: faker.person.firstName(),
        last_name: faker.person.lastName(),
        email: faker.internet.email(),
        location: faker.location.city(),
        job_area: faker.person.jobArea(),
        company: faker.company.name(),
        job_title: faker.person.jobTitle(),
        id: faker.string.uuid(),
    };
}

function generateLogEntry(user) {
    return {
        ...user,
        timestamp: faker.date.recent().toISOString(),
    };
}

// BackPressure implemantation para nao sobrecarregar o Node.
function writeRecord(line) {
    return new Promise((resolve) => {
        if (!stream.write(line)) {
            stream.once('drain', resolve);
        } else {
            resolve();
        }
    });
}

function convertFromBytestoGb(size) {
    return (size / 1024 / 1024 / 1024).toFixed(4);
}

console.log(
    `Gerando logs de acesso falsos em ${LOG_FILE}... Ctrl+C para parar.`,
);
console.log(`Limite de registros: ${maxRecords.toLocaleString()}`);

const users = Array.from({ length: 5 }, generateUser);

process.on('SIGINT', () => {
    stream.end(() => {
        const { size } = statSync(LOG_FILE);
        console.log(
            `Geração Interrompida. Registros: ${count.toLocaleString()}, Tamanho do Arquivo: ${convertFromBytestoGb(size)} GB`,
        );
    });
});

let count = 0;
while (count < maxRecords) {
    const user = faker.helpers.arrayElement(users);
    const record = generateLogEntry(user);
    await writeRecord(JSON.stringify(record) + '\n');
    count++;

    if (count % LOG_INTERVAL === 0) {
        const { size } = statSync(LOG_FILE);
        console.log(
            `Registros: ${count.toLocaleString()}, Tamanho do Arquivo: ${convertFromBytestoGb(size)} GB`,
        );
    }
}

stream.end(() => {
    const { size } = statSync(LOG_FILE);
    console.log(
        `Geração Concluída. Registros: ${count.toLocaleString()}, Tamanho do Arquivo: ${convertFromBytestoGb(size)} GB`,
    );
});
