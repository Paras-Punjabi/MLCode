FROM python:3.9-bullseye

RUN apt-get update && apt-get install -y build-essential && rm -rf /var/lib/apt/lists/*

WORKDIR /code
COPY . .

RUN pip install --no-cache-dir --upgrade pip
RUN pip install --no-cache-dir -r requirements.txt

# Register Python kernel
RUN python -m ipykernel install --name "python3" --display-name "Python 3" --user

WORKDIR /app
RUN mkdir -p /app/code /app/dataset

EXPOSE 8888

CMD ["python", "/code/app.py"]
