# Directus 内容后台

本目录提供日记数据所需的 Directus + PostgreSQL 本地环境。Directus 负责管理后台和数据 API，PostgreSQL 保存数据。

## 首次启动

1. 安装并启动 Docker Desktop。
2. 将 `.env.example` 复制为 `.env`，修改数据库密码、Directus Secret 和管理员密码。
3. 在本目录运行：

   ```powershell
   docker compose up -d
   ```

4. 等 Directus 启动后，在项目根目录运行：

   ```powershell
   node backend/directus/bootstrap.mjs
   ```

   脚本会自动创建 `diary_entries` 集合、字段和公开只读权限，并导入当前 74 条日记。重复运行会更新已有记录，不会重复创建。

5. 打开 `http://localhost:8055/admin` 登录管理后台。
6. 将项目根目录的 `.env.example` 复制为 `.env`，重启 Vite：

   ```powershell
   npm run dev
   ```

以后在 Directus 中修改并发布日记，刷新网站即可看到最新内容。

## 数据规则

- `status`：只有 `published` 会展示在网站上。
- `slug`：稳定唯一标识，Excel 每行对应一个 `cat-diary-NNN`。
- `narrative`：猫咪叙述。
- `location`：地点。
- `area`：区域，使用 `config.js` 中的区域选项。导入时读取 Excel D 列，缺失时可在后台补充。
- `era`：时代。
- `sort`：列表顺序。
- `source_row`：来源 Excel 行号，便于追溯。

重新运行导入脚本只新增或更新记录。Excel 中删除的记录会保留在 Directus，方便在后台确认后归档，避免误删线上内容。

## 生产环境

- 为 Directus 使用独立域名并启用 HTTPS。
- 替换所有示例密码和 Secret。
- 把根目录 `.env` 中的 `VITE_DIRECTUS_URL` 改为正式 API 地址。
- 把 `.env` 中的 `CORS_ORIGIN` 改为正式网站地址。
- Directus 只向公开角色开放已发布日记的读取权限；管理操作必须登录。

## 角色、猫咪和搭档图鉴

在项目根目录运行以下命令，同步角色、猫咪和搭档，不修改日记。

```powershell
node backend/directus/bootstrap.mjs --catalogs
```

- `characters` 按形态保存角色。用 `slug` 对应来源标识，`legacy_id` 对应列表链接。原有五份详情保存在 `legacy_detail`，由 `legacy_detail_id` 保留原链接编号。
- `partners` 按《搭档.7z》的截图顺序保存。单独导入可运行 `node backend/directus/bootstrap.mjs --partners`。截图未提供入手方法，字段留空供后台补录。能力数值和装备为截图当时的状态。
- `cats` 按截图顺序保存猫咪。图集每行 5 列，共 7 行，行列号从零开始。图片仍由网站的 `public` 目录提供，部署时请一并保留。
- 导入的新记录默认发布，后台手动新建的记录默认是草稿。公开接口仅读取已发布内容。更新时保留后台发布状态，不删除来源中移除的记录。
- 导入后请勿更改稳定标识。来源与后台同时修改同一条记录时，脚本会报告冲突并保留后台内容。
- 前端通过根目录的 `VITE_DIRECTUS_URL` 读取已发布内容。后台保存后刷新页面即可查看。未配置地址时使用本地快照，接口失败时显示回退提示，正常返回空集合时保持为空。
- 角色名按当前名称模式读取 `international_name`、`cn_name` 或 `jp_name`，未提供译名时回退到 `name`。旧链接保留 `legacy_detail` 中的旧版资料，切换形态时只显示已发布的关联项。
- 首页通过聚合接口读取角色、猫咪、搭档及日记数量，攻略投稿的角色选项来自已发布的角色名称。
