package gadgetexport

import (
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type Deps struct {
	DB     *gorm.DB
	Secret string
}

// RegisterRoutes registers the export authorization contract on the
// authenticated /v1 router. Relative paths mirror the API contract:
// GET /me, POST /export/authorize, POST /export/confirm.
func RegisterRoutes(r gin.IRouter, deps Deps) {
	h := NewHandler(NewService(deps.DB, deps.Secret))
	r.GET("/me", h.Me)
	r.POST("/export/authorize", h.Authorize)
	r.POST("/export/confirm", h.Confirm)
}
