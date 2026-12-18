import React from "react";
import { Card, Avatar, Typography, Button } from "@douyinfe/semi-ui";
import { IconUser } from "@douyinfe/semi-icons";
import { useSelector } from "react-redux";
import { RootState } from "@/store/store";
import { useNavigate } from "react-router-dom";

const { Text } = Typography;


const HeaderBanner: React.FC = () => {
  const { profile } = useSelector((state: RootState) => state.user);
  const navigator = useNavigate();

  return (
    <Card>
      <div className="flex items-center justify-between">
        <div className="flex items-center">
          <Avatar
            size="large"
            src={profile?.userInfo?.avatar}
            style={{
              marginRight: "16px",
              backgroundColor: "rgba(255, 255, 255, 0.2)",
            }}
          >
            <IconUser style={{ color: "white" }} />
          </Avatar>

          <div>
            <Text
              strong
              style={{
                color: "var(--semi-color-text-0)",
                fontSize: "18px",
                display: "block",
                marginBottom: "4px",
              }}
            >
              欢迎，{profile?.userInfo?.nickname || profile?.username || "用户"}！
            </Text>

            <Text style={{ color: "var(--semi-color-text-2)" }}>
              祝您有美好的一天
            </Text>
          </div>
        </div>
        {profile?.roles?.includes("xjfz") && (
          <div>
            <Button type="primary" onClick={() => navigator('/factory-orders')}>
              晓
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
};

export default HeaderBanner;
