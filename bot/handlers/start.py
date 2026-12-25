from aiogram import Router
from aiogram.filters import Command
from aiogram.types import Message
from bot.keyboards import keyboard

router = Router()


@router.message(Command("start", "app"))
async def start(message: Message, web_url: str):
    await message.answer(
        "Добро пожаловать в Hogwarts Sales Assistant!\n\n"
        "Твой персональный помощник по обработке возражений и повторным касаниям.\n\n"
        "Выбирай подходящий скрипт, копируй сообщение и используй его в общении с клиентами.",
        reply_markup=keyboard(web_url),
    )
