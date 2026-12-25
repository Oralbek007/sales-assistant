import asyncio
from aiogram import Bot, Dispatcher, F
from bot.config import settings
from bot.handlers import start, help


async def main():
    try:
        token, url = settings()
    except ValueError as error:
        raise SystemExit(str(error)) from None
    dispatcher = Dispatcher()
    dispatcher.message.filter(F.chat.type == "private")
    dispatcher.include_routers(start.router, help.router)
    await dispatcher.start_polling(Bot(token), web_url=url)


if __name__ == "__main__":
    asyncio.run(main())
