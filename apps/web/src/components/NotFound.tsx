import React from "react";
import { Button, Empty } from "@douyinfe/semi-ui";
import { useNavigate } from "react-router-dom";
import {
  IllustrationConstruction,
  IllustrationConstructionDark,
} from "@douyinfe/semi-illustrations";
const NotFound: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="w-screen h-screen flex flex-col items-center justify-center">
      <Empty
        image={<IllustrationConstruction style={{ width: 500, height: 500 }} />}
        darkModeImage={
          <IllustrationConstructionDark style={{ width: 500, height: 500 }} />
        }
        title="404"
        description="开始！"
      >
        <div>
          <Button
            size="large"
            onClick={() => navigate("/")}
            style={{ padding: "6px 24px", marginRight: 12 }}
            type="primary"
            theme="solid"
          >
            返回首页
          </Button>
          <Button
            size="large"
            onClick={() => navigate(-1)}
            style={{ padding: "6px 24px", marginRight: 12 }}
            type="primary"
            theme="solid"
          >
            返回上一级
          </Button>
        </div>
      </Empty>
    </div>
  );
};

export default NotFound;
