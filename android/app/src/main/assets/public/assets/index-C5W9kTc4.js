const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/web-ZwryuDRY.js","assets/index-B1X5NrHD.js","assets/index-BpI7hYEu.css"])))=>i.map(i=>d[i]);
import { r as registerPlugin, _ as __vitePreload } from "./index-B1X5NrHD.js";
const App = registerPlugin("App", {
  web: () => __vitePreload(() => import("./web-ZwryuDRY.js"), true ? __vite__mapDeps([0,1,2]) : void 0).then((m) => new m.AppWeb())
});
export {
  App
};
