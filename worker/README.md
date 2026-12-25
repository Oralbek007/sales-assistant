# Hogwarts Sales AI

Единственная цель публикации — существующий Worker `hogwarts-sales-ai` в аккаунте с поддоменом `oralbekzainullin-07.workers.dev`. Wrangler собирает модули вместе с тремя JSON из соседней папки webapp/data. Процесс на Mac и Python не требуются.

## Проверка на компьютере

Из корня репозитория с Node.js 24 и npm выполните

```sh
cd worker
npm ci
npm test
npm run check
```

Тесты используют вымышленные значения, локальный workerd, временный SQLite и имитацию Google. check выполняет только `wrangler deploy --dry-run`. Реальные секреты не нужны. Файл .dev.vars.example показывает имена переменных. Не помещайте действующие ключи в файлы, историю команд или чат.

## Обновление после явного разрешения

1. Убедитесь в Cloudflare Dashboard, что выбран существующий Worker. Сохраните текущую версию для отката и сверьте его bindings, маршруты и миграции с wrangler.toml. Конфигурация предполагает первую SQLite-миграцию v1. Если в аккаунте уже есть миграции, сохраните их историю и добавьте UserLimit с новым тегом. Не запускайте создание Worker.
2. Проверьте тариф Workers Free и доступность бесплатной квоты Gemini в своём проекте без платёжного аккаунта. Не включайте биллинг. По умолчанию используется `gemini-3.1-flash-lite`. Другую доступную модель Flash с JSON schema можно указать в GEMINI_MODEL в wrangler.toml. Сверяйтесь с [тарифами Gemini](https://ai.google.dev/gemini-api/docs/pricing) и [лимитами Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/).
3. Из worker выполните команды ниже. Если аккаунт или имя не совпадает, остановитесь до записи секретов. Команды secret put меняют облачную конфигурацию и могут активировать новую версию. Вводите значения только в интерактивный запрос CLI. Если секрет уже настроен и действителен, пропустите соответствующую команду. Для BOT_TOKEN используйте перевыпущенный токен бота, который открывает Mini App. В ALLOWED_USER_IDS введите числовые Telegram ID менеджеров через запятую без @username.

```sh
npx wrangler login
npx wrangler whoami
npx wrangler deployments list --name hogwarts-sales-ai
npx wrangler secret put GEMINI_API_KEY --name hogwarts-sales-ai
npx wrangler secret put BOT_TOKEN --name hogwarts-sales-ai
npx wrangler secret put ALLOWED_USER_IDS --name hogwarts-sales-ai
npm run deploy
curl -fsS https://hogwarts-sales-ai.oralbekzainullin-07.workers.dev/health
```

4. После публикации frontend проверьте через меню Telegram вход разрешённого и постороннего аккаунтов, оба языка и копирование на тестовых фразах. Повторите деплой Worker после изменения JSON. GitHub Actions обновляет только frontend.

## Контракт и ограничения

- Публичный GET /health возвращает {"ok":true} и не проверяет Google или секреты.
- POST /api/generate принимает application/json с полями message (1–1500 символов), context (до 800), audience (student/parent), type (obj/follow), language (ru/kk), tone (friendly/expert/business/short/reasoned). Ответ содержит objection, motivation, strategy, responses из трёх строк и nextStep.
- Браузер передаёт исходную строку Telegram.WebApp.initData в X-Telegram-Init-Data. Сервер проверяет HMAC по [алгоритму Telegram](https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app), возраст до часа с допуском 30 секунд вперёд и список ID. Пустой список закрывает доступ. По истечении часа заново откройте Mini App. Разрешён только Origin https://oralbek007.github.io. Подпись обязательна независимо от Origin. Не публикуйте initData.
- SQLite Durable Object внутри того же Worker хранит только временные метки до 40 принятых запросов на менеджера. Лимиты в скользящих окнах — 5 за минуту и 40 за сутки. Ошибки провайдера тоже расходуют лимит. При недоступности хранилища генерация блокируется.
- 400 означает ошибку ввода, 401 — авторизацию, 403 — Origin, 429 — rate_limit или quota, 502 — ошибку ответа, 503 — настройки, сеть или недоступность службы. Содержимое ошибок провайдера не возвращается.
- Worker получает текст для классификации в памяти. В Google передаются только фиксированные признаки из словаря, параметры из разрешённых списков, публичные примеры и заполненные факты о компании без contacts. Неизвестные детали теряются. Приложение не пишет переписку в логи или базу. Не включайте логирование тел запросов. На бесплатном тарифе учитывайте условия обработки данных Google. Не добавляйте конфиденциальные данные в JSON.
- Ограничения промпта и проверка ответа не гарантируют фактическую точность. Проверяйте текст перед отправкой. При отказе клиента от общения прекратите переписку.
