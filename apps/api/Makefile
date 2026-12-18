# FishDreamGo 后端 Makefile
# Windows 下若无 make，可直接使用对应的 .cmd 脚本或 `go run` 命令（见 README）。
# 注意：Makefile 的缩进必须是 TAB。

APP_NAME    := FishDreamGo
BIN_DIR     := bin
SERVER_BIN  := $(BIN_DIR)/server
GO          := go
GOLANGCI    := golangci-lint

.DEFAULT_GOAL := help
.PHONY: help init tidy fmt fmt-check vet lint test test-race cover build run air clean db-init db-check check all

help: ## 显示所有可用命令
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-14s\033[0m %s\n", $$1, $$2}'

init: ## 安装开发工具（air / golangci-lint / govulncheck）
	$(GO) install github.com/air-verse/air@latest
	$(GO) install github.com/golangci/golangci-lint/cmd/golangci-lint@latest
	$(GO) install golang.org/x/vuln/cmd/govulncheck@latest

tidy: ## 整理依赖
	$(GO) mod tidy

fmt: ## 格式化代码
	gofmt -s -w .

fmt-check: ## 检查格式（CI 用，非 0 退出即有文件未格式化）
	@out=$$(gofmt -s -l .); if [ -n "$$out" ]; then echo "以下文件未格式化："; echo "$$out"; exit 1; fi

vet: ## go vet 静态检查
	$(GO) vet ./...

lint: ## golangci-lint（需先 make init）
	$(GOLANGCI) run ./...

test: ## 单元测试
	$(GO) test ./...

test-race: ## 单元测试（竞态检测，CI 必开）
	$(GO) test -race ./...

cover: ## 生成覆盖率报告（仓库当前无测试文件，会提示无数据）
	$(GO) test -coverprofile=coverage.out ./...
	@if [ -s coverage.out ]; then $(GO) tool cover -func=coverage.out | tail -1; else echo "没有测试文件，未生成覆盖率数据"; fi

build: ## 构建当前平台二进制
	$(GO) build -trimpath -tags nomsgpack -ldflags "-s -w" -o $(SERVER_BIN) ./cmd/server

# -s -w            去掉符号表与 DWARF（体积约 -30%）
# -trimpath        不写入本机绝对路径（产物可复现，不泄漏 C:\Users\...）
# -tags nomsgpack  不编译 gin 的 msgpack 绑定（再 -6MB；项目只用 JSON）
# 实测 32.39MB -> 16.45MB。不要加 -buildvcs=false：它会写回含绝对路径的版本信息，抵消 -trimpath。
build-linux: ## 交叉编译 Linux amd64（部署用）
	CGO_ENABLED=0 GOOS=linux GOARCH=amd64 $(GO) build -trimpath -tags nomsgpack -ldflags "-s -w" -o $(BIN_DIR)/server-linux-amd64 ./cmd/server

run: ## 直接运行（不热重载）
	$(GO) run ./cmd/server

air: ## 热重载开发（推荐）
	air

db-init: ## 初始化本地开发数据库（建库 + 导入 sql/*.sql）
	$(GO) run ./cmd/dbtool -init

db-check: ## 检查数据库连通性与表清单
	$(GO) run ./cmd/dbtool -check

check: fmt-check vet test ## 提交前的本地门禁

clean: ## 清理构建产物
	@rm -rf $(BIN_DIR) tmp/main.exe tmp/main tmp/build-errors.log coverage.out

all: fmt-check vet test build ## 完整流水线
