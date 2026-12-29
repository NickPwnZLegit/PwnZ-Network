import {askHI} from "./ask.mjs";
document.querySelector("[data-pwnz-hi]")?.append(askHI({network:true,name:"PwnZ"}));
