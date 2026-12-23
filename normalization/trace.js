import { randomUUID } from 'crypto';

const createTrace = (domain, rawInput) => ({
    trace_id: randomUUID(),
    domain,
    raw_input: rawInput ?? null,
    timestamp: new Date().toISOString(),
    stages: []
});

const logStage = (trace, stageNumber, stageName, data = {}) => {
    const { startedAt, ...rest } = data;
    const entry = {
        stage_number: stageNumber,
        stage_name: stageName,
        ...rest,
        durasi_ms: typeof startedAt === 'number' ? Date.now() - startedAt : 0
    };

    trace.stages.push(entry);
    return entry;
};

const saveTrace = async (trace, finalStatus, finalResult) => {
    if (!trace) return;

    const db = globalThis.__db;
    if (!db) return;

    const finalStageReached = trace.stages?.length
        ? Math.max(...trace.stages.map(stage => Number(stage.stage_number) || 0))
        : 0;

    const query = `
        INSERT INTO normalization_traces (
            trace_id,
            domain,
            raw_input,
            final_stage_reached,
            final_status,
            final_result,
            trace_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `;

    try {
        await new Promise((resolve, reject) => {
            db.query(
                query,
                [
                    trace.trace_id,
                    trace.domain,
                    trace.raw_input ?? null,
                    finalStageReached,
                    finalStatus,
                    finalResult ?? null,
                    JSON.stringify(trace)
                ],
                (err) => {
                    if (err) reject(err);
                    else resolve();
                }
            );
        });
    } catch (error) {
        console.error('Failed to save normalization trace:', error);
    }
};

export { createTrace, logStage, saveTrace };
