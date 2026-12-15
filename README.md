# gru-pro.ru

Общий каталог приложений и лендинги для скачивания:

- `/` — каталог трёх приложений;
- `/klapp-pro/` — KLAPP Pro, приложение: https://app.gru-pro.ru (репозиторий `klapp-guide_web`);
- `/trust-code/` — Код доверия;
- `/mesoestetic/` — справочник mesoestetic, включая `/brand/` и `/diagnostika/`; веб-приложение: https://grudnyaks.github.io/mesoestetic-guide_ru/ (репозиторий `mesoestetic-guide_ru`).

Сайт публикуется из корня ветки `main` через GitHub Pages. Домен задаёт файл `CNAME`.

## APK KLAPP Pro

Текущий независимо проверенный APK — **4.126/code 211**: `klapp-pro/download/KLAPP-Pro-v4.126.apk`. Обе кнопки скачивания на `/klapp-pro/` ведут на этот фактический файл на лендинге, а номер версии указан рядом с основной кнопкой.

После каждой успешной сборки и независимой приёмки нового выпуска APK копируется сюда из GitHub Release, обновляются обе ссылки и номер версии. После Pages публично скачанный файл сверяется с проверенным Release по байтам или SHA-256.

## Обновление лендинга Mesoestetic

Генераторы находятся в `mesoestetic/tools/`:

```sh
cd mesoestetic
python3 tools/build_landing.py /полный/путь/к/mesoestetic-guide_ru/index.html
python3 tools/build_brand.py /полный/путь/к/mesoestetic-guide_ru
python3 tools/build_diag.py /полный/путь/к/mesoestetic-guide_ru
```

QR KLAPP Pro генерируется на странице и ведёт на `https://gru-pro.ru/klapp-pro/`. QR «Кода доверия» ведёт на `https://gru-pro.ru/trust-code/`; Telegram-QR не зависят от адресов страниц.
