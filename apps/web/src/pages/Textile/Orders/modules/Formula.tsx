import { Typography } from "@douyinfe/semi-ui";
import katex from "katex";
import 'katex/dist/katex.min.css';
import React, { useEffect } from "react";

const { Title, Text } = Typography;

// 自定义KaTeX渲染组件
const KatexRender = ({ formula }: { formula: string }) => {
  const ref = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (ref.current) {
      katex.render(formula, ref.current, {
        throwOnError: false,
        displayMode: true,
      });
    }
  }, [formula]);

  return <div ref={ref} />;
};

const Formula = () => {
  return (
    <div style={{ padding: "16px 0" }}>
      <Title heading={5} style={{ marginBottom: 16 }}>
        核心计算公式
      </Title>

      <div style={{ marginBottom: 24 }}>
        <Text strong>综合纤度计算:</Text>
        <div style={{ marginTop: 8 }}>
          <KatexRender
            formula={String.raw`\text{综合纤度} = \frac{\text{氨纶纤度}}{\text{拉比}} + \text{锦纶纤度}`}
          />
        </div>
      </div>

      <div style={{ marginBottom: 24 }}>
        <Text strong>落筒计长器计算:</Text>
        <div style={{ marginTop: 8 }}>
          <KatexRender
            formula={String.raw`\text{落筒计长器} = \frac{\text{成品卷重} \times \text{标准长度}}{\text{综合纤度}}`}
          />
        </div>
      </div>

      <div style={{ marginBottom: 24 }}>
        <Text strong>出线速度计算:</Text>
        <div style={{ marginTop: 8 }}>
          <KatexRender
            formula={String.raw`\text{出线速度} = \frac{\text{锭速}}{\text{捻度}}`}
          />
        </div>
      </div>

      <div style={{ marginBottom: 24 }}>
        <Text strong>设定计时器:</Text>
        <div style={{ marginTop: 8 }}>
          <KatexRender
            formula={String.raw`\text{设定计时器} = \frac{\text{落筒计长器}}{\text{出线速度}}`}
          />
        </div>
      </div>

      <div style={{ marginBottom: 24 }}>
        <Text strong>单付经纱完成时间:</Text>
        <div style={{ marginTop: 8 }}>
          <KatexRender
            formula={String.raw`\text{单付经纱完成时间} = \frac{\text{设定计时器}}{60 \times 24} + \text{单经开机消耗天数}`}
          />
        </div>
      </div>

      <div style={{ marginBottom: 24 }}>
        <Text strong>多付经纱完成时间:</Text>
        <div style={{ marginTop: 8 }}>
          <KatexRender
            formula={String.raw`\text{多付经纱完成时间} = \text{付数} \times \text{单付经纱完成时间}`}
          />
        </div>
      </div>

      <div style={{ marginBottom: 24 }}>
        <Text strong>喂入罗拉传动比:</Text>
        <div style={{ marginTop: 8 }}>
          <KatexRender
            formula={String.raw`\text{喂入罗拉传动比}(i) = \frac{3741.069}{\text{捻度} \times \text{拉比}}`}
          />
        </div>
        <div style={{ marginTop: 8 }}>
          <KatexRender
            formula={String.raw`i = \frac{A_1 \times A_3}{A_2 \times A_4}`}
          />
        </div>
        <Text type="tertiary" style={{ fontSize: "12px", marginTop: 4 }}>
          通过调整A₁-A₄四个齿轮的齿数组合来匹配目标传动比
        </Text>
      </div>

      <div style={{ marginBottom: 24 }}>
        <Text strong>捻度传动比:</Text>
        <div style={{ marginTop: 8 }}>
          <KatexRender
            formula={String.raw`\text{捻度传动比}(i) = \frac{1345.996}{\text{捻度}}`}
          />
        </div>
        <div style={{ marginTop: 8 }}>
          <KatexRender
            formula={String.raw`i = \frac{B_1 \times B_3}{B_2 \times B_4}`}
          />
        </div>
        <Text type="tertiary" style={{ fontSize: "12px", marginTop: 4 }}>
          通过调整B₁-B₄齿轮组来精确控制实际捻度值
        </Text>
      </div>

      <div style={{ marginBottom: 24 }}>
        <Text strong>卷取传动比:</Text>
        <div style={{ marginTop: 8 }}>
          <KatexRender
            formula={String.raw`\text{卷取传动比}(i) = \frac{C_1 \times C_3}{C_2 \times C_4} \times \frac{100}{875}`}
          />
        </div>
        <Text type="tertiary" style={{ fontSize: "12px", marginTop: 4 }}>
          卷取速率由C₁-C₄齿轮组合和固定常数0.875共同决定
        </Text>
      </div>

      <div style={{ marginBottom: 24 }}>
        <Text strong>台日产量计算:</Text>
        <div style={{ marginTop: 8 }}>
          <KatexRender
            formula={String.raw`\text{台日产量} = \frac{\text{锭速} \times \text{综合纤度} \times 1440 \times \text{机型锭数}}{9000 \times \text{捻度} \times 1000}`}
          />
        </div>
      </div>

      {/* 月产量计算 */}
      <div style={{ marginBottom: 24 }}>
        <Text strong>月产量计算:</Text>
        <div style={{ marginTop: 8 }}>
          <KatexRender
            formula={String.raw`\text{月产量} = {\text{台日产量} \times \text{时间月数}}`}
          />
        </div>
      </div>

      <Title heading={5} style={{ margin: "24px 0 16px" }}>
        计算流程
      </Title>
      <ol style={{ lineHeight: 2 }}>
        <li>输入原料参数（氨纶纤度、锦纶纤度、拉比）</li>
        <li>输入工艺参数（锭速、捻度、机型锭数）</li>
        <li>系统自动计算综合纤度</li>
        <li>根据综合纤度计算产量和时间参数</li>
        <li>最终生成生产计划</li>
      </ol>
    </div>
  );
};

export default Formula;
