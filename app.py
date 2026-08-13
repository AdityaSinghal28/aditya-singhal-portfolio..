import streamlit as st
import streamlit.components.v1 as components

# Set premium page layout configuration
st.set_page_config(
    page_title="Aditya Kumar Singhal | Developer Portfolio",
    page_icon="👨‍💻",
    layout="wide",
    initial_sidebar_state="collapsed"
)

# Hide Streamlit brand elements via CSS injection for a professional developer look
hide_style = """
    <style>
    #MainMenu {visibility: hidden;}
    footer {visibility: hidden;}
    header {visibility: hidden;}
    .block-container {padding: 0rem; margin: 0rem; max-width: 100% !important;}
    iframe {border: none; width: 100vw; height: 100vh;}
    body {overflow: hidden;}
    </style>
"""
st.markdown(hide_style, unsafe_allow_html=True)

# Load the main index.html file
try:
    with open("index.html", "r", encoding="utf-8") as f:
        html_content = f.read()
except FileNotFoundError:
    st.error("Error: index.html not found. Please ensure it is present in the deployment root.")
    html_content = ""

if html_content:
    # Inject client-side configuration or override window properties if needed
    # Note: Streamlit HTML components are sandboxed in an iframe
    components.html(html_content, height=1200, scrolling=True)
