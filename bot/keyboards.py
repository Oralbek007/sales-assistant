from aiogram.types import InlineKeyboardButton, InlineKeyboardMarkup, WebAppInfo


def keyboard(url):
    button = InlineKeyboardButton(text="Открыть помощник", web_app=WebAppInfo(url=url))
    return InlineKeyboardMarkup(inline_keyboard=[[button]])
