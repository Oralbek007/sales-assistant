from aiogram import Router
from aiogram.filters import Command
from aiogram.types import Message

router = Router()


@router.message(Command("help"))
async def help_command(message: Message):
    await message.answer("/start — приветствие\n/app — открыть помощник\n"
                         "Найди ситуацию, выбери язык и скопируй ответ. "
                         "Избранное доступно только на этом устройстве.")
