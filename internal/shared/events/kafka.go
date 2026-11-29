package events

import (
	"context"
	"encoding/json"
	"strings"
	"time"

	"github.com/segmentio/kafka-go"
	"go.uber.org/zap"
)

// Publisher sends domain events to Kafka. A nil Publisher, or one created
// without brokers, silently does nothing, so the API works without Kafka.
type Publisher struct{ w *kafka.Writer }

func New(brokers, topic string, log *zap.Logger) *Publisher {
	if strings.TrimSpace(brokers) == "" {
		return &Publisher{}
	}
	return &Publisher{w: &kafka.Writer{
		Addr:                   kafka.TCP(strings.Split(brokers, ",")...),
		Topic:                  topic,
		Balancer:               &kafka.Hash{},
		AllowAutoTopicCreation: true,
		Async:                  true,
		BatchTimeout:           50 * time.Millisecond,
		Completion: func(_ []kafka.Message, err error) {
			if err != nil {
				log.Warn("kafka publish failed", zap.Error(err))
			}
		},
	}}
}

func (p *Publisher) Publish(_ context.Context, key string, v any) {
	if p == nil || p.w == nil {
		return
	}
	b, err := json.Marshal(v)
	if err != nil {
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	_ = p.w.WriteMessages(ctx, kafka.Message{Key: []byte(key), Value: b})
}

func (p *Publisher) Close() error {
	if p == nil || p.w == nil {
		return nil
	}
	return p.w.Close()
}
