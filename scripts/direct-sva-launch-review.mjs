// Offline CLI: read a private JSON file and print a documentary report to stdout.
import {readFileSync} from "node:fs";
import {prepareDirectSvaManagementReview} from "../backend/src/direct-sva-launch-review.mjs";
try{
 if(process.argv.length!==3)throw new Error("Usage: node scripts/direct-sva-launch-review.mjs /private/path/input.json");
 const data=readFileSync(process.argv[2],"utf8");
 if(Buffer.byteLength(data)>2*1024*1024)throw new Error("INPUT_TOO_LARGE");
 const result=prepareDirectSvaManagementReview(JSON.parse(data));
 process.stdout.write(JSON.stringify(result,null,2)+"\n");
}catch(error){
 // Avoid emitting confidential financial inputs or internal file paths.
 process.stderr.write("SVA_REVIEW_FAILED: "+(error instanceof SyntaxError?"INVALID_JSON":/^[A-Z_]+$/.test(error?.message||"")?error.message:"INVALID_INPUT_OR_FILE")+"\n");
 process.exitCode=1;
}
