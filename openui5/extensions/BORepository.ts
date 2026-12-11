/**
 * @license
 * Copyright Color-Coding Studio. All Rights Reserved.
 *
 * Use of this source code is governed by an Apache License, Version 2.0
 * that can be found in the LICENSE file at http://www.apache.org/licenses/LICENSE-2.0
 */
namespace sap {
    export namespace extension {
        export namespace repository {
            /** 数据说明 */
            export interface IDataInfo {
                /** 数据类型 */
                type: string | Function | object;
                /** 属性-键 */
                key: string;
                /** 属性-描述 */
                text: string;
                /** 属性-注释 */
                note?: string;
            }
            /** 值-描述-注释 */
            export class KeyText extends ibas.KeyText {
                constructor(key?: string, text?: string, note?: string) {
                    super();
                    this.key = key;
                    this.text = text;
                    this.note = note;
                }
                /** 注释 */
                note: string;
            }
            type FetchResult = ibas.IList<KeyText> | Error;

            function completeOnce(onCompleted: (values: FetchResult) => void): (values: FetchResult) => void {
                let completed = false;
                return (values: FetchResult): void => {
                    if (completed || !(onCompleted instanceof Function)) {
                        return;
                    }
                    completed = true;
                    try {
                        onCompleted(values);
                    } catch (error) {
                        ibas.logger.log(error);
                    }
                };
            }

            /**
             * 查询数据
             * @param boRepository 仓库实例
             * @param dataInfo 数据信息
             * @param criteria 查询
             * @param onCompleted 完成事件
             */
            export function fetch(boRepository: ibas.BORepositoryApplication, dataInfo: IDataInfo, criteria: ibas.ICriteria, onCompleted: (values: FetchResult) => void): void {
                const complete = completeOnce(onCompleted);
                try {
                    if (!(boRepository instanceof ibas.BORepositoryApplication)) {
                        throw new Error(ibas.i18n.prop("sys_invalid_parameter", "boRepository"));
                    }
                    let boName: string;
                    if (typeof dataInfo.type === "function") {
                        boName = ibas.objects.nameOf(dataInfo.type);
                    } else if (typeof dataInfo.type === "object") {
                        boName = ibas.objects.nameOf(dataInfo.type);
                    } else if (typeof dataInfo.type === "string") {
                        boName = dataInfo.type;
                    }
                    if (ibas.strings.isEmpty(boName)) {
                        throw new Error(ibas.i18n.prop("sys_invalid_parameter", "dataInfo.type"));
                    }
                    let propertyKey: string = dataInfo.key;
                    if (ibas.strings.isEmpty(propertyKey)) {
                        throw new Error(ibas.i18n.prop("sys_invalid_parameter", "dataInfo.key"));
                    }
                    let propertyText: string = dataInfo.text;
                    if (ibas.strings.isEmpty(propertyText)) {
                        propertyText = propertyKey;
                    }
                    const keyPath = propertyKey.split(".");
                    const textPath = propertyText.split(".");
                    const notePath = dataInfo.note ? dataInfo.note.split(".") : undefined;
                    let methodName: string = ibas.strings.format("fetch{0}", boName);
                    let method: Function = boRepository[methodName];
                    if (!(method instanceof Function)) {
                        throw new Error(ibas.i18n.prop("sys_invalid_parameter", methodName));
                    }
                    method.call(boRepository, {
                        criteria: ibas.objects.isNull(criteria) ? new ibas.Criteria() : criteria,
                        onCompleted(opRslt: ibas.IOperationResult<any>): void {
                            try {
                                if (opRslt.resultCode !== 0) {
                                    throw new Error(opRslt.message);
                                }
                                const values = new ibas.ArrayList<KeyText>();
                                for (const item of opRslt.resultObjects) {
                                    const selectedRows = new Map<any[], number>();
                                    for (const keyValue of readValues(item, keyPath, selectedRows)) {
                                        // 描述和注释沿用键所在集合的行位置。
                                        const textValue = readValues(item, textPath, selectedRows, 0, false).next().value;
                                        const noteValue = notePath ? readValues(item, notePath, selectedRows, 0, false).next().value : undefined;
                                        const keys = Array.isArray(keyValue) ? keyValue : [keyValue];
                                        const texts = Array.isArray(textValue) ? textValue : [textValue];
                                        const notes = Array.isArray(noteValue) ? noteValue : [noteValue];
                                        for (let index = 0; index < keys.length; index++) {
                                            if (ibas.objects.isNull(keys[index])) {
                                                continue;
                                            }
                                            const text = texts[index];
                                            const note = notes[index];
                                            values.add(
                                                new KeyText(
                                                    String(keys[index]),
                                                    ibas.objects.isNull(text) ? "" : String(text),
                                                    ibas.objects.isNull(note) ? undefined : String(note)
                                                )
                                            );
                                        }
                                    }
                                }
                                complete(values);
                            } catch (error) {
                                complete(error);
                            }
                        }
                    });
                } catch (error) {
                    complete(error);
                }
            }
            /**
             * 获取数据属性值
             * @param data 数据
             * @param property 属性(items.code | code)
             */
            export function propertyValues(data: any, property: string): ibas.IList<any> {
                const values = new ibas.ArrayList<any>();
                for (const value of readValues(data, property.split("."), new Map<any[], number>())) {
                    values.add(value);
                }
                return values;
            }

            function* readValues(data: any, path: string[], selectedRows: Map<any[], number>, index = 0, expandArrays = true): IterableIterator<any> {
                if (ibas.objects.isNull(data)) {
                    return;
                }
                if (index === path.length) {
                    yield data;
                } else if (Array.isArray(data)) {
                    const selectedRow = selectedRows.get(data);
                    if (selectedRow !== undefined) {
                        yield* readValues(data[selectedRow], path, selectedRows, index, expandArrays);
                    } else if (expandArrays) {
                        for (let row = 0; row < data.length; row++) {
                            selectedRows.set(data, row);
                            yield* readValues(data[row], path, selectedRows, index, expandArrays);
                        }
                        selectedRows.delete(data);
                    }
                } else {
                    yield* readValues(data[path[index]], path, selectedRows, index + 1, expandArrays);
                }
            }

            const BATCH_WAIT_TIME: number = 15;
            const BATCH_MAX_KEYS: number = 30;
            const BATCH_MAX_CONCURRENT_REQUESTS: number = 3;
            const BATCH_EXPIRATION_TIME: number = 600000;
            const BATCH_DEFAULT_REQUEST_TIMEOUT: number = 30000;
            type KeyResult = KeyText[] | Error;
            const batchesByRepository = new WeakMap<ibas.BORepositoryApplication, BatchQueue>();

            /**
             * 批量查询键值。等待 15 毫秒，或累计 30 个不同的待查键时立即发出。
             * 其他查询保留原条件，直接查询。
             */
            export function batchFetch(
                boRepository: ibas.BORepositoryApplication,
                dataInfo: IDataInfo,
                criteria: ibas.ICriteria,
                onCompleted: (values: FetchResult) => void
            ): void {
                const complete = completeOnce(onCompleted);
                const keys = batchKeys(dataInfo, criteria);
                if (!(boRepository instanceof ibas.BORepositoryApplication) || keys.length === 0) {
                    fetch(boRepository, dataInfo, criteria, complete);
                    return;
                }
                const type = typeof dataInfo.type === "string" ? dataInfo.type : ibas.objects.nameOf(dataInfo.type);
                const batchKey = JSON.stringify([type, dataInfo.key, dataInfo.text, dataInfo.note]);
                let queue = batchesByRepository.get(boRepository);
                if (!queue) {
                    queue = new BatchQueue(boRepository);
                    batchesByRepository.set(boRepository, queue);
                }
                let batch = queue.batches.get(batchKey);
                if (!batch) {
                    batch = new BatchTask(queue, { type, key: dataInfo.key, text: dataInfo.text, note: dataInfo.note });
                    queue.batches.set(batchKey, batch);
                    setTimeout(() => queue.batches.delete(batchKey), BATCH_EXPIRATION_TIME);
                }
                batch.add(keys, complete);
            }

            function batchKeys(dataInfo: IDataInfo, criteria: ibas.ICriteria): string[] {
                if (
                    !dataInfo?.type ||
                    !dataInfo.key ||
                    !criteria?.conditions?.length ||
                    criteria.noChilds === false ||
                    !ibas.objects.isNull(criteria.result) ||
                    criteria.businessObject ||
                    criteria.remarks ||
                    criteria.sorts?.length ||
                    criteria.childCriterias?.length ||
                    [dataInfo.key, dataInfo.text, dataInfo.note].some((path) => path?.includes("."))
                ) {
                    return [];
                }
                const keys: string[] = [];
                for (const condition of criteria.conditions) {
                    if (
                        !condition ||
                        condition.alias !== dataInfo.key ||
                        condition.operation !== ibas.emConditionOperation.EQUAL ||
                        condition.comparedAlias ||
                        condition.bracketOpen ||
                        condition.bracketClose ||
                        ibas.objects.isNull(condition.value) ||
                        (keys.length > 0 && condition.relationship !== ibas.emConditionRelationship.OR)
                    ) {
                        return [];
                    }
                    keys.push(String(condition.value));
                }
                return keys;
            }

            class BatchQueue {
                readonly batches = new Map<string, BatchTask>();
                private readonly waiting: (() => void)[] = [];
                private active = 0;

                constructor(private readonly boRepository: ibas.BORepositoryApplication) {}

                enqueue(dataInfo: IDataInfo, criteria: ibas.ICriteria, complete: (values: FetchResult) => void): void {
                    this.waiting.push(() => {
                        let completed = false;
                        const finish = (values: FetchResult): void => {
                            if (completed) {
                                return;
                            }
                            completed = true;
                            clearTimeout(timer);
                            try {
                                complete(values);
                            } finally {
                                this.active--;
                                Promise.resolve().then(() => this.dispatch());
                            }
                        };
                        const timeout = this.boRepository.timeout > 0 ? this.boRepository.timeout : BATCH_DEFAULT_REQUEST_TIMEOUT;
                        const timer = setTimeout(() => finish(new Error(ibas.strings.format("{0} - {1}", 10408, ibas.i18n.prop("sys_network_error")))), timeout);
                        fetch(this.boRepository, dataInfo, criteria, finish);
                    });
                    this.dispatch();
                }

                private dispatch(): void {
                    while (this.active < BATCH_MAX_CONCURRENT_REQUESTS && this.waiting.length > 0) {
                        const start = this.waiting.shift();
                        this.active++;
                        start();
                    }
                }
            }

            class BatchTask {
                private readonly cachedDatas = new Map<string, KeyText[]>();
                private readonly requests = new Map<string, Promise<KeyResult>>();
                private pending = new Map<string, (value: KeyResult) => void>();
                private timer: number;

                constructor(
                    private readonly queue: BatchQueue,
                    private readonly dataInfo: IDataInfo
                ) {}

                add(keys: string[], complete: (values: FetchResult) => void): void {
                    const requests = new Map<string, Promise<KeyText[]>>();
                    for (const key of new Set(keys)) {
                        requests.set(
                            key,
                            this.request(key).then((value) => {
                                if (value instanceof Error) {
                                    throw value;
                                }
                                return value;
                            })
                        );
                    }
                    Promise.all(keys.map((key) => requests.get(key))).then((values) => {
                        const result = new ibas.ArrayList<KeyText>();
                        for (const rows of values) {
                            result.add(rows);
                        }
                        complete(result);
                    }, complete);
                }

                private request(key: string): Promise<KeyResult> {
                    const cached = this.cachedDatas.get(key);
                    if (cached) {
                        return Promise.resolve(cached);
                    }
                    const running = this.requests.get(key);
                    if (running) {
                        return running;
                    }
                    const request = new Promise<KeyResult>((resolve) => this.pending.set(key, resolve));
                    this.requests.set(key, request);
                    if (this.pending.size >= BATCH_MAX_KEYS) {
                        this.flush();
                    } else if (this.timer === undefined) {
                        this.timer = setTimeout(() => this.flush(), BATCH_WAIT_TIME);
                    }
                    return request;
                }

                private flush(): void {
                    clearTimeout(this.timer);
                    this.timer = undefined;
                    const pending = this.pending;
                    this.pending = new Map<string, (value: KeyResult) => void>();
                    this.queue.enqueue(this.dataInfo, this.criteria(pending.keys()), (values) => {
                        const rowsByKey = new Map<string, KeyText[]>();
                        if (!(values instanceof Error)) {
                            for (const value of values) {
                                const key = comparableKey(value.key);
                                let rows = rowsByKey.get(key);
                                if (!rows) {
                                    rows = [];
                                    rowsByKey.set(key, rows);
                                }
                                rows.push(value);
                            }
                        }
                        for (const [key, resolve] of pending) {
                            if (values instanceof Error) {
                                this.finish(key, values, resolve);
                                continue;
                            }
                            if (pending.size === 1) {
                                this.finish(key, values, resolve);
                                continue;
                            }
                            const rows = rowsByKey.get(comparableKey(key)) ?? [];
                            if (rows.some((row) => row.key !== key)) {
                                // 字符串表示不同时，由仓库用原键确认是否等值。
                                this.queue.enqueue(this.dataInfo, this.criteria([key]), (matching) => {
                                    this.finish(key, matching, resolve);
                                });
                            } else {
                                this.finish(key, rows, resolve);
                            }
                        }
                    });
                }

                private criteria(keys: Iterable<string>): ibas.ICriteria {
                    const criteria = new ibas.Criteria();
                    criteria.noChilds = true;
                    for (const key of keys) {
                        const condition = criteria.conditions.create();
                        condition.alias = this.dataInfo.key;
                        condition.value = key;
                        if (criteria.conditions.length > 1) {
                            condition.relationship = ibas.emConditionRelationship.OR;
                        }
                    }
                    return criteria;
                }

                private finish(key: string, values: KeyResult, resolve: (value: KeyResult) => void): void {
                    this.requests.delete(key);
                    if (values instanceof Error) {
                        resolve(values);
                    } else if (values.length > 0) {
                        this.cachedDatas.set(key, values);
                        resolve(values);
                    } else {
                        resolve([new KeyText(key, key)]);
                    }
                }
            }

            function comparableKey(key: string): string {
                const integer = /^([+-]?)(\d+)$/.exec(key);
                if (integer) {
                    const digits = integer[2].replace(/^0+(?=\d)/, "");
                    return integer[1] === "-" && digits !== "0" ? "-" + digits : digits;
                }
                return key.toLowerCase();
            }
        }
    }
}
