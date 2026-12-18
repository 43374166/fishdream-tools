package contract

import (
	"strings"
	"testing"
)

func TestNormalizeContentRemovesRedundantBlankLines(t *testing.T) {
	got := normalizeContent("  合同标题  \r\n\r\n\r\n第一条  内容\r\n")
	want := "合同标题\n\n第一条  内容"
	if got != want {
		t.Fatalf("unexpected content: %q", got)
	}
}

func TestNormalizeImportedContentJoinsSoftWrappedLines(t *testing.T) {
	input := `采购合同

甲方：星河科技有限公司
乙方：远山智能设备有限公司
第 1 页 共 2 页
### 第 2 页

本合同由双方在平等自愿的基础上订立。
双方应当依照约定全面履行各自义务。

第一条 采购标的
1.1 设备名称、型号和数量以附件为准。
附件作为本合同不可分割的组成部分。
1.2 设备应符合约定技术标准。`

	got := normalizeImportedContent(input)
	if !strings.Contains(got, "本合同由双方在平等自愿的基础上订立。双方应当依照约定全面履行各自义务。") {
		t.Fatalf("soft-wrapped paragraph was not joined: %q", got)
	}
	if !strings.Contains(got, "1.1 设备名称、型号和数量以附件为准。附件作为本合同不可分割的组成部分。") {
		t.Fatalf("numbered clause continuation was not joined: %q", got)
	}
	if !strings.Contains(got, "甲方：星河科技有限公司\n乙方：远山智能设备有限公司") {
		t.Fatalf("party fields should remain standalone: %q", got)
	}
	if !strings.Contains(got, "第一条 采购标的\n\n1.1") {
		t.Fatalf("clause heading spacing was not preserved: %q", got)
	}
	if strings.Contains(got, "第 1 页") || strings.Contains(got, "第 2 页") {
		t.Fatalf("page marker should be removed: %q", got)
	}
}

func TestJoinImportedFragmentsAddsSpaceForEnglishWrap(t *testing.T) {
	got := joinImportedFragments([]string{"Payment shall", "be completed"})
	if got != "Payment shall be completed" {
		t.Fatalf("unexpected English join: %q", got)
	}
}

func TestNormalizeImportedContentRepairsSplitNumberedBlocks(t *testing.T) {
	input := `1.

房屋租金为每月人民币叁仟元整（¥5000.00）。

2.

乙方应提前[]日支付租金。

第四条

押金

1.

乙方应支付押金人民币10000元。`

	got := normalizeImportedContent(input)
	if !strings.Contains(got, "1. 房屋租金为每月人民币叁仟元整（¥5000.00）。") {
		t.Fatalf("split numbered block was not repaired: %q", got)
	}
	if !strings.Contains(got, "2. 乙方应提前[]日支付租金。") {
		t.Fatalf("second numbered block was not repaired: %q", got)
	}
	if !strings.Contains(got, "第四条 押金") {
		t.Fatalf("split article title was not repaired: %q", got)
	}
	if !strings.Contains(got, "1. 乙方应支付押金人民币10000元。") {
		t.Fatalf("deposit item was not repaired: %q", got)
	}
}

func TestTitleFromFileName(t *testing.T) {
	if got := titleFromFileName("采购合同.docx"); got != "采购合同" {
		t.Fatalf("unexpected title: %q", got)
	}
	if got := titleFromFileName(".pdf"); got != defaultDraftName {
		t.Fatalf("empty title should fall back, got %q", got)
	}
}

func TestFillDerivedFields(t *testing.T) {
	item := &Contract{Content: "甲方：甲公司\n乙方：乙公司\n\n第一条 合作内容"}
	fillDerivedFields(item)
	if item.WordCount == 0 || item.Preview == "" {
		t.Fatalf("derived fields were not populated: %+v", item)
	}
	if strings.Contains(item.Preview, "\n") {
		t.Fatalf("preview should be single line: %q", item.Preview)
	}
}

func TestStatusAndTypeNormalization(t *testing.T) {
	if got := normalizeStatus("signed", false); got != StatusSigned {
		t.Fatalf("unexpected status: %s", got)
	}
	if got := normalizeStatus("invalid", false); got != StatusDraft {
		t.Fatalf("invalid status should fall back to draft: %s", got)
	}
	if got := normalizeType(""); got != defaultType {
		t.Fatalf("unexpected type: %s", got)
	}
}
