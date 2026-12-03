import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SkinProvider, useSkin } from "./skin-provider";

/*
 * SSR 回归：服务端渲染时没有 document，SkinProvider 必须只用 initialSkin（根布局读到的 cookie）。
 * 若在服务端误读 document.cookie，整个站点会直接 500。
 */

function Consumer() {
  const { skin } = useSkin();
  return <span>{skin}</span>;
}

describe("SkinProvider（SSR）", () => {
  it("用 initialSkin 渲染，不访问 document", () => {
    const html = renderToStaticMarkup(
      <SkinProvider initialSkin="qixi">
        <Consumer />
      </SkinProvider>,
    );
    expect(html).toContain("qixi");
  });
});
