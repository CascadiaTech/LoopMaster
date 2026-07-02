import "./receiver/sdk/bootstrap.js";
import { NativeConnection, Worker } from "@temporalio/worker";
import * as activities from "./activities/index.js";
import { TASK_QUEUE } from "./shared/constants.js";

async function run(): Promise<void> {
  const address = process.env.TEMPORAL_ADDRESS ?? "localhost:7233";
  const connection = await NativeConnection.connect({ address });

  const worker = await Worker.create({
    connection,
    namespace: process.env.TEMPORAL_NAMESPACE ?? "default",
    taskQueue: TASK_QUEUE,
    workflowsPath: new URL("./workflows/index.js", import.meta.url).pathname,
    activities,
  });

  console.log(`LoopMaster worker listening on task queue "${TASK_QUEUE}" (${address})`);
  await worker.run();
}

run().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
