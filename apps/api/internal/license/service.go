package license

import (
	"context"
	"crypto/ecdsa"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"

	"FishDreamGo/internal/models"
	"FishDreamGo/internal/utils"
)

// 领域错误：由 handler 映射为业务码，service 不感知 HTTP。
var (
	// ErrNotFound 签发记录不存在
	ErrNotFound = errors.New("签发记录不存在")
	// ErrInvalidID 路径里的记录 ID 不是合法的正整数
	ErrInvalidID = errors.New("无效的ID格式")
	// ErrInvalidInput 输入不满足业务规则（买家编号、名称、机器码、日期、备注等）
	ErrInvalidInput = errors.New("参数不合法")
	// ErrKeyUnavailable 签发私钥不可用（未配置或格式错误）；handler 映射为 503
	ErrKeyUnavailable = errors.New("签发私钥不可用")
	// ErrRecordSave 签名成功但留痕入库失败
	ErrRecordSave = errors.New("签发成功但记录入库失败")
	// ErrInternal 其它服务端内部错误
	ErrInternal = errors.New("服务内部错误")
)

const (
	// LicenseDateLayout 授权日期格式：payload 里的 issued/expires 都是这个格式
	LicenseDateLayout = "2006-01-02"
	// TimeLayout 统一的时间字符串格式（数据库 create_time/update_time）
	TimeLayout = "2006-01-02 15:04:05"
)

// recordStore 签发记录存储行为，由 *Repository 实现。
//
// 抽成接口的唯一目的：让「签发（签名）→ 验签」的往返用例可以在没有 MySQL 的情况下
// 跑完整条链路（用假实现注入），生产路径注入的仍然是 *Repository。
type recordStore interface {
	Create(ctx context.Context, rec *License) error
	List(ctx context.Context, f ListFilter) ([]License, int64, error)
	Delete(ctx context.Context, id uint) (int64, error)
}

// Service 激活码业务编排：入参校验 + 调用 utils 签名/验签 + 记录留痕。
type Service struct {
	repo recordStore
}

// NewService 创建激活码服务。
func NewService(repo *Repository) *Service { return &Service{repo: repo} }

// Issue 签发激活码：校验并规范化入参 → 服务端私钥签名 → 落库留痕。
func (s *Service) Issue(ctx context.Context, in IssueInput) (*IssueResult, error) {
	norm, err := normalizeIssueInput(in)
	if err != nil {
		return nil, err
	}

	// 字段顺序即 JSON 序列化顺序，签名与验签必须字节一致
	payload := &models.LicensePayload{
		V:       1,
		Buyer:   norm.Buyer,
		Name:    norm.Name,
		Machine: norm.Machine,
		Issued:  norm.Issued,
		Expires: norm.Expires,
	}
	licenseCode, payloadJSON, err := utils.SignLicense(payload)
	if err != nil {
		// 私钥缺失/格式错误：只回传可读原因，绝不回传密钥内容
		return nil, fmt.Errorf("%w: %s", ErrKeyUnavailable, err.Error())
	}

	now := time.Now().Format(TimeLayout)
	record := &License{
		Buyer:       norm.Buyer,
		Name:        norm.Name,
		Machine:     norm.Machine,
		Issued:      norm.Issued,
		Expires:     norm.Expires,
		LicenseCode: licenseCode,
		Payload:     payloadJSON,
		Remark:      norm.Remark,
		UserID:      norm.UserID,
		CreateTime:  now,
		UpdateTime:  now,
	}
	if err := s.repo.Create(ctx, record); err != nil {
		// 入库失败不返回码本身：字已经签好了，但前端拿不到可用的记录
		return nil, fmt.Errorf("%w: %s", ErrRecordSave, err.Error())
	}
	return &IssueResult{LicenseCode: licenseCode, Payload: payloadJSON, Record: record}, nil
}

// List 查询签发记录。
//
// q.UserID > 0 时只返回该用户签发的记录（签发记录绑定签发人：谁签的只能查谁签的），
// 由 handler 从登录令牌注入。
func (s *Service) List(ctx context.Context, q ListQuery) (*ListResult, error) {
	offset := 0
	if q.PageNum > 1 {
		offset = (q.PageNum - 1) * q.PageSize
		if offset < 0 { // int 溢出为负
			offset = 0
		}
	}
	rows, total, err := s.repo.List(ctx, ListFilter{
		UserID:    q.UserID,
		Buyer:     q.Buyer,
		Machine:   q.Machine,
		Keyword:   q.Keyword,
		StartTime: q.StartTime,
		EndTime:   q.EndTime,
		OrderBy:   q.OrderBy,
		SortOrder: q.SortOrder,
		Offset:    offset,
		Limit:     q.PageSize,
	})
	if err != nil {
		return nil, err
	}
	return &ListResult{Rows: rows, Total: total}, nil
}

// Delete 删除一条签发记录（路径 ID 为字符串，格式非法返回 ErrInvalidID）。
func (s *Service) Delete(ctx context.Context, rawID string) error {
	id, err := strconv.Atoi(strings.TrimSpace(rawID))
	if err != nil || id <= 0 {
		return ErrInvalidID
	}
	affected, err := s.repo.Delete(ctx, uint(id))
	if err != nil {
		return err
	}
	if affected == 0 {
		return ErrNotFound
	}
	return nil
}

// Verify 服务端验签（自检 / 售后排查用）。
//
// 优先用当前配置私钥对应的公钥；私钥没配好时退化为验证方内置公钥：
// 能验过说明码本身是对的（与历史行为一致）。
func (s *Service) Verify(code string) (*VerifyResult, error) {
	pub, err := s.publicKey()
	if err != nil {
		pub, err = utils.ParseECPublicKeyBase64(utils.VerifierPublicKeyBase64)
		if err != nil {
			return nil, fmt.Errorf("%w: 内置公钥解析失败: %s", ErrInternal, err.Error())
		}
	}

	payload, verifyErr := utils.VerifyLicense(strings.TrimSpace(code), pub)
	if verifyErr != nil {
		// 验签不通过是业务结果而不是系统故障：HTTP 200 + code 200 + valid=false
		return &VerifyResult{Valid: false, Reason: verifyErr.Error()}, nil
	}
	return &VerifyResult{Valid: true, Payload: payload}, nil
}

// PublicKey 返回当前签发公钥与验证方内置公钥的比对结果（公钥可公开）。
//
// 私钥未就绪 / 公钥导出失败时同样返回 info（含 Error 可读原因），
// 由 handler 决定提示文案：这类失败是「配置问题」而不是系统故障。
func (s *Service) PublicKey() (*PublicKeyInfo, error) {
	info := &PublicKeyInfo{
		VerifierPublicKey: utils.VerifierPublicKeyBase64,
		PrivateKeyPath:    utils.LicensePrivateKeyPath(),
	}

	pub, err := s.publicKey()
	if err != nil {
		info.Error = err.Error()
		return info, fmt.Errorf("%w: %s", ErrKeyUnavailable, err.Error())
	}

	publicKey, err := utils.EncodeECPublicKeySPKI(pub)
	if err != nil {
		info.Error = err.Error()
		return info, fmt.Errorf("%w: 导出公钥失败: %s", ErrInternal, err.Error())
	}

	info.Available = true
	info.PublicKey = publicKey
	info.MatchesVerifier = publicKey == utils.VerifierPublicKeyBase64
	return info, nil
}

// publicKey 取当前配置私钥对应的公钥。
func (s *Service) publicKey() (*ecdsa.PublicKey, error) {
	priv, err := utils.LoadLicensePrivateKey()
	if err != nil {
		return nil, err
	}
	return &priv.PublicKey, nil
}

// normalizeIssueInput 校验并规范化签发入参。
//
// 校验顺序与历史一致（买家编号 → 名称 → 机器码 → 签发日期 → 到期日期 → 备注），
// 保证同一个非法请求返回的首条错误文案不变。
func normalizeIssueInput(in IssueInput) (IssueInput, error) {
	out := in

	// ---- 买家编号 ----
	out.Buyer = strings.TrimSpace(in.Buyer)
	if out.Buyer == "" {
		return IssueInput{}, fmt.Errorf("%w: 买家编号不能为空", ErrInvalidInput)
	}
	if len([]rune(out.Buyer)) > 64 {
		return IssueInput{}, fmt.Errorf("%w: 买家编号过长（最多 64 字）", ErrInvalidInput)
	}

	// ---- 买家名称 ----
	out.Name = strings.TrimSpace(in.Name)
	if len([]rune(out.Name)) > 128 {
		return IssueInput{}, fmt.Errorf("%w: 买家名称过长（最多 128 字）", ErrInvalidInput)
	}

	// ---- 机器码：宽容输入，严格校验 ----
	out.Machine = utils.NormalizeMachine(in.Machine)
	if strings.TrimSpace(in.Machine) != "" && !utils.IsValidMachineCode(out.Machine) {
		return IssueInput{}, fmt.Errorf("%w: 机器码必须是 16 位十六进制（例如 eedf102570cea6e1）；留空表示不绑定机器", ErrInvalidInput)
	}

	// ---- 签发日期 ----
	out.Issued = strings.TrimSpace(in.Issued)
	if out.Issued == "" {
		out.Issued = time.Now().Format(LicenseDateLayout)
	}
	issuedTime, err := time.ParseInLocation(LicenseDateLayout, out.Issued, time.Local)
	if err != nil {
		return IssueInput{}, fmt.Errorf("%w: 签发日期格式应为 YYYY-MM-DD", ErrInvalidInput)
	}
	out.Issued = issuedTime.Format(LicenseDateLayout)

	// ---- 到期日期：Expires 优先，否则按 Days 计算，都没有 = 永久 ----
	out.Expires = strings.TrimSpace(in.Expires)
	switch {
	case out.Expires != "":
		expiresTime, parseErr := time.ParseInLocation(LicenseDateLayout, out.Expires, time.Local)
		if parseErr != nil {
			return IssueInput{}, fmt.Errorf("%w: 到期日期格式应为 YYYY-MM-DD", ErrInvalidInput)
		}
		if expiresTime.Before(issuedTime) {
			return IssueInput{}, fmt.Errorf("%w: 到期日期不能早于签发日期", ErrInvalidInput)
		}
		out.Expires = expiresTime.Format(LicenseDateLayout)
	case in.Days > 0:
		out.Expires = issuedTime.AddDate(0, 0, in.Days).Format(LicenseDateLayout)
	}

	// ---- 备注 ----
	out.Remark = strings.TrimSpace(in.Remark)
	if len([]rune(out.Remark)) > 255 {
		return IssueInput{}, fmt.Errorf("%w: 备注过长（最多 255 字）", ErrInvalidInput)
	}

	return out, nil
}
